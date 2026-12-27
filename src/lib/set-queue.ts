
"use client";

import { useSyncExternalStore } from "react";
import { cache } from "./photo-cache";
import { discard, optimize, retry, transfer, type Transfer } from "./photo-transfer";
import { addBagSet, hasBagSet } from "./store";
import type { Photo } from "./sets/analyze";
import type { Design } from "./sets/curator";
import type { Space } from "./sets/dimensions";
import { makeLine, approvalInput } from "./sets/shop";

type Job = { id: string; design: Design; space?: Space; files: File[]; created: number };
type State = { phase: "checking" | "idle" | "active" | "paused" | "done"; text: string; percent?: number };
const initial: State = { phase: "checking", text: "" };
let state = initial;
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function useQueue() {
  return useSyncExternalStore(subscribe, () => state, () => initial);
}
function show(next: State) {
  state = next;
  listeners.forEach(fn => fn());
}
const idle = () => show({ phase: "idle", text: "" });
let job: Job | undefined;
let parts: Transfer[] = [];
let controller: AbortController | undefined;
let persistent = true;
let cancelled = false;

async function save() {
  if (!persistent || !job) return;
  try { await cache("progress", { id: job.id, parts }); }
  catch { persistent = false; }
}
async function clear() {
  await cache("job", null).catch(() => {});
  await cache("progress", null).catch(() => {});
  job = undefined;
  parts = [];
}
async function work(j: Job, signal: AbortSignal) {
  const { design, files, id, space } = j;
  const loaded = files.map(() => 0);
  const total = files.reduce((n, file) => n + file.size, 0);
  let next = 0, checked = 0;
  const lines: Parameters<typeof addBagSet>[0] = [];
  function report() {
    const percent = Math.floor(100 * loaded.reduce((a,b) => a+b, 0) / total);
    show({ phase: "active", percent, text: (percent === 100 ? "Verifying prints" : "Uploading " + percent + "%") +
      " · " + checked + "/" + files.length + " ready" + (persistent ? "" : " · Keep this tab open") });
  }
  async function worker() {
    while (next < files.length) {
      signal.throwIfAborted();
      const i = next++;
      const receipt = await transfer(files[i], parts[i], n => { loaded[i] = n; report(); }, signal, save);
      const line = makeLine(design, i, id, receipt, space);
      const result = await retry(async () => {
        const response = await fetch("/api/orders/print-approval", {
          signal, method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(approvalInput(line)),
        });
        if (response.status >= 500) throw Error("Print verification interrupted.");
        return response.json();
      }, signal);
      if (!result.approval) {
        parts[i] = {};
        await save();
        throw Error(result.error || "Could not verify the print.");
      }
      lines[i] = { ...line, approval: result.approval };
      checked++;
      report();
    }
  }
  const tasks = [worker(), worker()];
  try { await Promise.all(tasks); }
  catch (error) {
    controller?.abort();
    await Promise.allSettled(tasks);
    throw error;
  }
  signal.throwIfAborted();
  if (!hasBagSet(id, files.length) && !addBagSet(lines)) throw Error("Check bag space and retry.");
}

async function run(prepare?: (signal: AbortSignal) => Promise<Job>) {
  if (controller) return;
  cancelled = false;
  controller = new AbortController();
  const signal = controller.signal;
  show({ phase: "active", text: "Preparing prints…" });
  try {
    if (prepare) {
      job = await prepare(signal);
      parts = job.files.map(() => ({}));
      persistent = true;
      try { await cache("job", job); await save(); }
      catch { persistent = false; }
    }
    if (!job) return idle();
    signal.throwIfAborted();
    await work(job, signal);
    await clear();
    show({ phase: "done", text: "Set added to bag" });
  } catch (error) {
    if (cancelled) {
      parts.forEach(discard);
      await clear();
      idle();
    } else show({ phase: "paused", text: error instanceof Error ? error.message : "Transfer interrupted" });
  } finally { controller = undefined; }
}

export function enqueue(id: string, design: Design, items: Photo[], space?: Space) {
  if (state.phase !== "idle" && state.phase !== "done") return false;
  void run(async signal => {
    const files: File[] = [];
    for (const [i, index] of design.order.entries()) {
      signal.throwIfAborted();
      const f = design.wall.frames[i];
      const inset = 2 * ((f.skin ?? design.wall.skin).faceWidthMm + (f.border ?? design.border));
      show({ phase: "active", text: "Sizing print " + (i+1) + "/" + design.order.length });
      files.push(await optimize(items[index], f.w - inset, f.h - inset, design.fit[i], f.zoom));
    }
    return { id, files, design, space, created: Date.now() };
  });
  return true;
}
export function resume() { if (state.phase === "paused") void run(); }
export function dismiss() { if (state.phase === "done") idle(); }
export async function cancel() {
  if (controller) { cancelled = true; controller.abort(); return; }
  if (job) { parts.forEach(discard); await clear(); }
  idle();
}
let started = false;
export async function restore() {
  if (started) return;
  started = true;
  try {
    job = await cache<Job>("job");
    if (job) {
      if (Date.now() - job.created > 86400000 || hasBagSet(job.id, job.files.length)) await clear();
      else {
        const saved = await cache<{ id: string; parts: Transfer[] }>("progress");
        parts = saved?.id === job.id ? saved.parts : job.files.map(() => ({}));
        show({ phase: "paused", text: "Unfinished wall set" });
        return;
      }
    }
  } catch { persistent = false; }
  idle();
}
