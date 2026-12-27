
import { PART, backgroundScale } from "./transfer-size";
import type { Upload } from "./sets/shop";
import type { Photo } from "./sets/analyze";

export type Receipt = Upload & { bytes: number; originalName: string };
export type PhotoReceipt = Receipt & {
  uploadId: string; fingerprint: string; thumbUrl: string; completed: number;
};
export type Transfer = {
  ticket?: { id: string; expires: number; signature: string; size: number };
  next?: number;
  upload?: Receipt;
};
const endpoint = "/api/uploads/parts";

// An alpha channel may disappear during resizing. Check the original before converting.
async function opaque(file: File, width: number, height: number) {
  if (file.type === "image/jpeg") return true;
  if (width * height > 24000000) return false;
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = 128;
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    for (let y = 0; y < height; y += 128) {
      if (y && y % 1024 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      ctx.clearRect(0, 0, width, 128);
      ctx.drawImage(bitmap, 0, -y);
      const { data } = ctx.getImageData(0, 0, width, Math.min(128, height-y));
      for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return false;
    }
    return true;
  } finally { bitmap.close(); canvas.width = 0; }
}

export async function optimize(photo: Photo) {
  const file = photo.file!;
  const scale = backgroundScale(photo.width, photo.height);
  if (file.size < 512 * 1024 || (scale === 1 && file.type === "image/jpeg")) return file;
  const width = Math.ceil(photo.width * scale), height = Math.ceil(photo.height * scale);
  if (Math.min(width, height) < 200) return file;
  try {
    if (!await opaque(file, photo.width, photo.height)) return file;
    const bitmap = await createImageBitmap(file, { resizeWidth: width, resizeHeight: height, resizeQuality: "high" });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    try {
      canvas.getContext("2d", { colorSpace: "srgb" })!.drawImage(bitmap, 0, 0);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", .95));
      if (blob && blob.type === "image/jpeg" && blob.size < file.size * .95)
        return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: blob.type });
    } finally {
      bitmap.close();
      canvas.width = 0;
    }
  } catch { /* Unsupported decoder or canvas. Keep the original. */ }
  return file;
}

export async function retry<T>(run: () => Promise<T>, signal: AbortSignal): Promise<T> {
  for (let i = 0; ; i++) {
    signal.throwIfAborted();
    try { return await run(); }
    catch (error) {
      if (signal.aborted || i >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 700 * 3 ** i));
    }
  }
}

async function api(action: string, data: object, signal?: AbortSignal) {
  const res = await fetch(endpoint, { method: "POST", signal,
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...data }) });
  const result = await res.json();
  if (!res.ok && result.missing == null) throw Error(result.error || "Transfer interrupted.");
  return result;
}

export function discard(t: Transfer) {
  if (t.ticket && !t.upload) void api("cancel", { ticket: t.ticket }).catch(() => {});
}

function put(url: string | null, chunk: Blob, t: Transfer, i: number, progress: (n: number) => void, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url || endpoint);
    xhr.timeout = 180000;
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    if (url) xhr.setRequestHeader("Cache-Control", "private, no-store");
    else {
      xhr.setRequestHeader("x-transfer", JSON.stringify(t.ticket));
      xhr.setRequestHeader("x-part", String(i));
    }
    const stop = () => xhr.abort();
    signal.addEventListener("abort", stop, { once: true });
    xhr.onloadend = () => signal.removeEventListener("abort", stop);
    const fail = () => reject(Error("Photo transfer interrupted. Check your connection."));
    xhr.onabort = xhr.onerror = xhr.ontimeout = fail;
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : fail();
    xhr.upload.onprogress = e => progress(i * PART + e.loaded);
    xhr.send(chunk);
  });
}

export async function transfer(file: File, t: Transfer, progress: (n: number) => void,
  signal: AbortSignal, save: () => Promise<void>): Promise<Receipt> {
  if (t.upload) { progress(file.size); return t.upload; }
  if (!t.ticket || t.ticket.expires <= Date.now() || t.ticket.size !== file.size) {
    t.ticket = (await retry(() => api("start", { size: file.size }, signal), signal)).ticket;
    t.next = 0;
    await save();
  }
  const ticket = t.ticket;
  let fallback = false;
  for (let i = t.next || 0; i * PART < file.size; i++) {
    const chunk = file.slice(i * PART, (i + 1) * PART);
    await retry(async () => {
      if (!fallback) {
        const { url } = await api("sign", { ticket, index: i }, signal);
        if (url) {
          try { return await put(url, chunk, t, i, progress, signal); }
          catch { signal.throwIfAborted(); fallback = true; }
        }
      }
      await put(null, chunk, t, i, progress, signal);
    }, signal);
    progress(Math.min(file.size, (i + 1) * PART));
    t.next = i + 1;
    await save();
  }
  const result = await retry(() => api("finish", { ticket, name: file.name.slice(0, 180) || "photo" }, signal), signal);
  if (result.missing != null) {
    t.next = result.missing;
    await save();
    throw Error("A photo part expired. Resume to replace it.");
  }
  t.upload = result.upload;
  await save();
  return result.upload;
}
