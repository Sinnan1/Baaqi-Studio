import type { Wall, Placement } from "./layout";

import rails from "./rails.json";

// Only exact catalog versions may use bundled previews. New uploads use
// the media service until the next set of static textures is published.
export function railPreview(url: string, corner = false) {
  const id = (rails as Record<string, string>)[url];
  if (id) return "/sets/rails/" + id + (corner ? "-corner" : "") + ".webp";
  if (/^\/api\/media\/frames\/[^/]+\/rail\.png(\?|$)/.test(url)) {
    return url + (url.includes("?") ? "&" : "?") + "preview=" + (corner ? "swatch" : "detail");
  }
  return url;
}

const textures = new Map<string, Promise<HTMLImageElement>>();

export function loadRail(source: string, corner = false): Promise<HTMLImageElement> {
  const url = railPreview(source, corner);
  const cached = textures.get(url);
  if (cached) return cached;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.fetchPriority = corner ? "low" : "high";
  img.src = url;
  const pending = img.decode().then(() => img).catch(error => {
    textures.delete(url);
    if (corner) return loadRail(source);
    if (url !== source) return loadImage(source);
    throw error;
  });
  if (textures.size >= 48) textures.delete(textures.keys().next().value!);
  textures.set(url, pending);
  return pending;
}

export function loadImage(url: string) {
  const img = new Image();
  img.src = url;
  return img.decode().then(() => img);
}

// Paint at a fixed resolution per physical millimetre. Only the small
// finished pictures move during transitions, never the original photos.
export function paintFrame(frame: Placement, skin: Wall["skin"], rail: HTMLImageElement,
  photo: HTMLImageElement, border: number, focus: number, fit = false) {
  const { w, h } = frame;
  const t = skin.faceWidthMm;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  const inset = t + border;
  const pw = w - 2 * inset;
  const ph = h - 2 * inset;
  // The bundled portrait includes a gilded surround. Crop inside it.
  const detail = photo.src.endsWith("/samples/portrait.jpg") ? 1.85 : 1;
  const zoom = Math.max(pw / photo.width, ph / photo.height) * (focus ? 1.45 : 1) * detail * (frame.zoom ?? 1);
  const sw = pw / zoom;
  const sh = ph / zoom;
  if (fit) {
    const scale = Math.min(pw / photo.width, ph / photo.height);
    const width = photo.width * scale, height = photo.height * scale;
    ctx.drawImage(photo, (w - width) / 2, (h - height) / 2, width, height);
  } else ctx.drawImage(photo, Math.max(0, Math.min(photo.width - sw, photo.width * (frame.focusX ?? (focus || .5)) - sw / 2)),
    Math.max(0, Math.min(photo.height - sh, photo.height * (frame.focusY ?? .5) - sh / 2)),
    sw, sh, inset, inset, pw, ph);

  ctx.save();
  ctx.shadowColor = "#21170f88";
  ctx.shadowBlur = Math.min(t, skin.rabbetDepthMm);
  ctx.shadowOffsetY = 4;
  ctx.lineWidth = t;
  ctx.strokeRect(t / 2, t / 2, w - t, h - t);
  ctx.restore();

  const tile = t * rail.width / rail.height;
  for (const length of [w, h, w, h]) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length, 0);
    ctx.lineTo(length - t, t);
    ctx.lineTo(t, t);
    ctx.closePath();
    ctx.clip();
    ctx.filter = skin.filterCss;
    for (let i = 0; i * tile < length; i++) {
      ctx.save();
      ctx.translate((i + i % 2) * tile, 0);
      if (i % 2) ctx.scale(-1, 1);
      ctx.drawImage(rail, 0, 0, tile + .8, t);
      ctx.restore();
    }
    ctx.restore();
    ctx.translate(length, 0);
    ctx.rotate(Math.PI / 2);
  }
  return canvas;
}
