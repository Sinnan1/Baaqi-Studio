"use client";

import { useSyncExternalStore } from "react";
import { cache } from "./photo-cache";
import { discard, optimize, retry, transfer, type Transfer, type PhotoReceipt } from "./photo-transfer";
import { addBagSet, getBag, patchSetLine, subscribeBag } from "./store";
import type { Photo } from "./sets/analyze";
import type { Design } from "./sets/curator";
import type { Space } from "./sets/dimensions";
import { makeLine, approvalInput } from "./sets/shop";
import { resolveComposition } from "./sets/line";

type Job = { id: string; design: Design; space?: Space; photos: Photo[] };
type Checkpoint = Transfer & { receipt?: PhotoReceipt; prepared?: File };
type Work = { controller: AbortController; owners: Set<string>; result: Promise<PhotoReceipt> };
const tasks = new Map<string, Work>();
const jobs = new Map<string, Job>();
const verifying = new Map<string, AbortController>();
const scheduled = new WeakSet<Photo>();
const failures = new Set<string>();
const listeners = new Set<() => void>();
let revision = 0;
function notify() { revision++; listeners.forEach(fn => fn()); }
function subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function usePhotoFailures() {
  useSyncExternalStore(subscribe, () => revision, () => 0);
  return (photo: Photo) => failures.has(photo.fingerprint!);
}

// One pool across the draft, all Bag groups and any higher-resolution replacements.
const waiting: (() => void)[] = [];
let running = 0;
async function worker<T>(run: () => Promise<T>) {
  if (running >= 2) await new Promise<void>(resolve => waiting.push(resolve));
  else running++;
  try { return await run(); }
  finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

function recent(receipt?: PhotoReceipt) {
  return receipt && Date.now() - receipt.completed < 71 * 3600000 ? receipt : undefined;
}
function remember(photo: Photo, receipt: PhotoReceipt) {
  if (recent(photo.receipt) && photo.receipt!.width > receipt.width) return;
  photo.receipt = receipt;
  void cache<{ items: Photo[] }>("draft", undefined, draft => {
    const match = draft.items.find(p => p.fingerprint === receipt.fingerprint);
    if (match && (!recent(match.receipt) || match.receipt!.width <= receipt.width)) match.receipt = receipt;
    return draft;
  }).catch(() => {});
}

function upload(photo: Photo, owner: string, original = false) {
  const fingerprint = photo.fingerprint!;
  const key = "photo:" + fingerprint + (original ? ":original" : "");
  const known = recent(photo.receipt);
  if (known && (!original || known.width >= photo.width)) return Promise.resolve(known);
  const existing = tasks.get(key);
  if (existing) {
    existing.owners.add(owner);
    return existing.result.then(receipt => {
      photo.receipt = receipt;
      return receipt;
    });
  }
  const controller = new AbortController();
  const signal = controller.signal;
  const owners = new Set([owner]);
  failures.delete(fingerprint);
  notify();
  const result = worker(async () => {
    signal.throwIfAborted();
    let state = await cache<Checkpoint>(key).catch(() => undefined) ?? {};
    signal.throwIfAborted();
    if (recent(state.receipt)) return state.receipt!;
    if (state.receipt) state = {};
    const save = async () => {
      signal.throwIfAborted();
      await cache(key, state).catch(() => {});
    };
    try {
      const file = state.prepared ?? (original ? photo.file! : await optimize(photo));
      signal.throwIfAborted();
      // Resume with the identical encoded bytes, even across browser upgrades.
      if (file !== photo.file) state.prepared = file;
      const r = await transfer(file, state, () => {}, signal, save);
      signal.throwIfAborted();
      const receipt = { ...r, uploadId: r.id, thumbUrl: r.previewUrl + "&variant=thumb",
        fingerprint, completed: Date.now() };
      state = { receipt };
      await save();
      return receipt;
    } catch (error) {
      if (signal.aborted) {
        discard(state);
        await cache(key, null).catch(() => {});
      }
      throw error;
    }
  }).then(receipt => {
    remember(photo, receipt);
    failures.delete(fingerprint);
    return receipt;
  }).catch(error => {
    if (!signal.aborted) failures.add(fingerprint);
    throw error;
  }).finally(() => {
    if (tasks.get(key)?.controller === controller) tasks.delete(key);
    notify();
  });
  tasks.set(key, { controller, result, owners });
  return result;
}

export function preload(photos: Photo[], retryFailed = false) {
  for (const photo of photos) {
    if (scheduled.has(photo) && !retryFailed && (!photo.receipt || recent(photo.receipt))) continue;
    scheduled.add(photo);
    photo.fingerprint ??= crypto.randomUUID();
    void upload(photo, "draft").catch(() => {});
  }
}

function abort(key: string, task: Work) {
  tasks.delete(key);
  task.controller.abort();
}

export function forgetPhoto(photo: Photo) {
  const prefix = "photo:" + photo.fingerprint;
  failures.delete(photo.fingerprint!);
  for (const key of [prefix, prefix + ":original"]) {
    const task = tasks.get(key);
    task?.owners.delete("draft");
    if (task && !task.owners.size) abort(key, task);
    if (!task?.owners.size && ![...jobs.values()].some(j => j.photos.some(p => p.fingerprint === photo.fingerprint)))
      void cache(key, null).catch(() => {});
  }
}

function lineFor(j: Job, i: number, r: PhotoReceipt) {
  return makeLine(j.design, i, j.id, r, j.space);
}
function needsOriginal(j: Job, i: number, r: PhotoReceipt) {
  const photo = j.photos[i];
  return (r.width < photo.width || r.height < photo.height) &&
    resolveComposition(lineFor(j, i, r).composition).ppi < 300;
}

async function prepare(j: Job, i: number) {
  const slot = i + 1;
  const key = j.id + ":" + slot;
  if (verifying.has(key)) return;
  const controller = new AbortController();
  verifying.set(key, controller);
  const signal = controller.signal;
  const photo = j.photos[i];
  try {
    let receipt = await upload(photo, j.id);
    signal.throwIfAborted();
    if (needsOriginal(j, i, receipt)) receipt = await upload(photo, j.id, true);
    signal.throwIfAborted();
    const line = lineFor(j, i, receipt);
    if (!patchSetLine(j.id, slot, { ...line, transferStatus: "verifying" })) throw Error("Bag changed");
    const result = await retry(async () => {
      const response = await fetch("/api/orders/print-approval", {
        signal, method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(approvalInput(line)),
      });
      if (response.status >= 500) throw Error("Print verification interrupted.");
      return response.json();
    }, signal);
    signal.throwIfAborted();
    if (!/^[a-f0-9]{64}$/.test(result.approval?.signature ?? "") || !result.approval.approvedAt) throw Error("Verification failed");
    if (!patchSetLine(j.id, slot, { approval: result.approval, transferStatus: "ready" }))
      throw Error("Bag changed");
  } catch {
    if (!signal.aborted) patchSetLine(j.id, slot, { transferStatus: "error" });
  } finally { verifying.delete(key); }
}

function reconcile() {
  const bag = getBag();
  for (const [id, job] of jobs) {
    const lines = bag.filter(l => l.transferJobId === id);
    if (lines.some(l => l.transferStatus !== "ready")) continue;
    jobs.delete(id);
    void cache("job:" + id, null).catch(() => {});
    if (lines.length) continue;
    job.photos.forEach((_, i) => verifying.get(id + ":" + (i+1))?.abort());
    for (const [key, task] of tasks) {
      if (task.owners.delete(id) && [...task.owners].every(owner => owner === "draft")) abort(key, task);
    }
  }
}

function run(job: Job, retryErrors = false) {
  for (const l of getBag()) {
    if (l.transferJobId !== job.id || l.transferStatus === "ready" || !l.composition?.wall) continue;
    const slot = l.composition.wall.slot;
    if (l.transferStatus === "error") {
      if (!retryErrors) continue;
      patchSetLine(job.id, slot, { transferStatus: l.uploadId ? "verifying" : "uploading" });
    }
    void prepare(job, slot - 1);
  }
}

export function enqueue(id: string, design: Design, items: Photo[], space?: Space) {
  const photos = design.order.map(index => items[index]);
  const job = { id, design, photos, space };
  const lines = photos.map((photo, i) => {
    const r = recent(photo.receipt);
    const known = r && !needsOriginal(job, i, r) ? r : undefined;
    const line = makeLine(design, i, id, known ?? {
      width: photo.width, height: photo.height, id: "", previewUrl: photo.thumb ?? photo.src,
    }, space);
    return { ...line, transferJobId: id, uploadId: known?.id ?? null,
      transferStatus: known ? "verifying" as const : "uploading" as const };
  });
  if (!addBagSet(lines)) return false;
  for (const photo of photos) {
    photo.fingerprint ??= crypto.randomUUID();
    scheduled.add(photo);
  }
  jobs.set(id, job);
  void cache("job:" + id, job).catch(() => {});
  run(job);
  return true;
}

export async function resume(id: string, retryErrors = true) {
  const job = jobs.get(id) ?? await cache<Job>("job:" + id).catch(() => undefined);
  const lines = getBag().filter(l => l.transferJobId === id && l.transferStatus !== "ready");
  if (!lines.length) return;
  if (!job) {
    for (const l of lines) if (l.composition?.wall) patchSetLine(id, l.composition.wall.slot, { transferStatus: "error" });
    return;
  }
  jobs.set(id, job);
  run(job, retryErrors);
}

let started = false;
export async function restore() {
  if (started) return;
  started = true;
  subscribeBag(reconcile);
  const ids = new Set(getBag().filter(l => l.transferJobId && l.transferStatus !== "ready").map(l => l.transferJobId));
  await Promise.all([...ids].map(id => id && resume(id, false)));
}
