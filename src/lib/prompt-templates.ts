export const PROMPT_KIND_LIST = ["RAIL", "DEPTH", "CORNER", "NEGATIVE"] as const;

export type PromptKind = (typeof PROMPT_KIND_LIST)[number];

export interface PromptMeta {
  kind: PromptKind;
  label: string;
  filename: string;
  target: string;
  hint: string;
}

export const PROMPT_META: Record<PromptKind, PromptMeta> = {
  RAIL: {
    kind: "RAIL",
    label: "Rail Sprite Prompt",
    filename: "rail.png",
    target: "PNG · 2000 px wide · 250–330 px tall · transparent background",
    hint: "Seamless straight moulding strip, orthographic top-down, even light. Used to build all four mitred sides in the Studio canvas.",
  },
  DEPTH: {
    kind: "DEPTH",
    label: "Depth Map Prompt",
    filename: "depth.png",
    target: "Grayscale PNG · exactly the same dimensions as rail.png",
    hint: "Optional relief map. White = highest raised carving, black = deepest recess. Drives the live gold glint when the cursor moves across the frame.",
  },
  CORNER: {
    kind: "CORNER",
    label: "Corner Sprite Prompt",
    filename: "corner.png",
    target: "PNG · square ~1600–2000 px · transparent background",
    hint: "Optional 90° corner ornament used for close-up corner detail and swatches.",
  },
  NEGATIVE: {
    kind: "NEGATIVE",
    label: "Negative Prompt / Avoid",
    filename: "",
    target: "Use as the negative prompt or 'avoid' list in your generator.",
    hint: "Keeps generations clean and sprite-ready.",
  },
};

export interface PromptVars {
  name: string;
  subtitle?: string | null;
  finishTag?: string | null;
  faceWidthMm: number;
  rabbetDepthMm: number;
}

export function buildDefaultPrompts(v: PromptVars): Record<PromptKind, string> {
  const finish = (v.finishTag || "antique").trim();
  const desc = (v.subtitle || "").trim();
  const detail = desc ? ` Surface character: ${desc}` : "";

  return {
    RAIL: `Create a seamless, tileable straight rail sprite of an ornate picture-frame moulding shown flat from directly above (orthographic top-down, zero perspective). Moulding: "${v.name}" in ${finish} finish.${detail} Face width ${v.faceWidthMm} mm, rabbet depth ${v.rabbetDepthMm} mm — show the full face profile from outer lip to inner sight edge, running horizontally across the entire frame. Output 2000 px wide, roughly 250–330 px tall, PNG with a transparent background. Even, soft studio lighting with no cast shadows and no reflections of a room. Sharp 6-color archival detail. The left and right edges must tile seamlessly when the strip is repeated side by side. No frame corners, no artwork inside, no text, no watermark.`,
    DEPTH: `Using the attached rail sprite as an exact reference, generate a matching grayscale height-map (depth map) with identical dimensions and 1:1 alignment. Pure white = the highest raised carving (crests, beads, outer lip ornament), mid-gray = smooth bevel slopes, pure black = deepest recesses and the inner rabbet. Keep every contour and ornament edge aligned pixel-for-pixel with the rail. Matte flat grayscale only — no lighting, no shading, no color, no background, no additional ornament. Output PNG at the exact same width and height as the rail sprite (2000 px wide).`,
    CORNER: `Create a top-left 90° corner sprite of the same "${v.name}" picture-frame moulding in ${finish} finish, matching the rail sprite exactly in carving depth, color and bevel. Orthographic top-down view, zero perspective, even soft studio light. Show the mitred 45° corner joint and the raised corner ornament inside a square frame, with the L-shaped corner occupying the top and left edges and transparent background everywhere else (the interior stays empty). Output a square PNG around 1600–2000 px. No artwork inside, no shadow on the background, no text, no watermark.`,
    NEGATIVE: `Perspective, tilted camera, diagonal view, room scene, framed photograph or artwork inside, hands, wall, cast shadow on background, drop shadow, gradient background, text, letters, watermark, signature, blurry edges, clipped or cropped ornament, visible tile seams, repeated pattern breaks, color cast, harsh flash, cartoon or illustration style, low resolution, jpeg artifacts.`,
  };
}

export function buildAiKit(
  slug: string,
  name: string,
  prompts: Partial<Record<PromptKind, string>>,
  faceWidthMm?: number
): string {
  const folder = `frames/${slug}/`;
  const lines: string[] = [
    `BAAQI — Frame Skin AI Kit`,
    `Moulding: ${name} (${slug})${faceWidthMm ? ` · face width ${faceWidthMm} mm` : ""}`,
    `Upload each generated file in Admin → Frames → ${name} → Assets.`,
    ``,
  ];
  for (const kind of PROMPT_KIND_LIST) {
    const meta = PROMPT_META[kind];
    const body = (prompts[kind] || "").trim();
    lines.push(`=== ${meta.label.toUpperCase()} ===`);
    if (meta.filename) {
      lines.push(`Target file: ${folder}${meta.filename} — ${meta.target}`);
    } else {
      lines.push(`Target: ${meta.target}`);
    }
    lines.push(body || "(empty)");
    lines.push(``);
  }
  return lines.join("\n");
}
