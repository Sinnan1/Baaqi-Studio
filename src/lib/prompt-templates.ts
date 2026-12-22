export const PROMPT_KIND_LIST = ["RAIL", "DEPTH", "CORNER", "NEGATIVE"] as const;

export type PromptKind = (typeof PROMPT_KIND_LIST)[number];

/**
 * Kinds stored and edited per moulding in the admin prompt library.
 * RAIL/DEPTH now come from the universal Nano Banana prompts in
 * UNIVERSAL_PIPELINE_PROMPTS; only CORNER + NEGATIVE stay per moulding.
 */
export const LIBRARY_PROMPT_KINDS: PromptKind[] = ["CORNER", "NEGATIVE"];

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
    ``,
    `RAIL + DEPTH use the universal Nano Banana prompts below (attach the raw photo).`,
    `CORNER + NEGATIVE are this moulding's own prompts — edit them in Admin → Frames → ${name} → AI image prompt library.`,
    ``,
  ];

  const universal: Array<{ kind: PromptKind; body: string }> = [
    { kind: "RAIL", body: UNIVERSAL_PIPELINE_PROMPTS.rail },
    { kind: "DEPTH", body: UNIVERSAL_PIPELINE_PROMPTS.depth },
  ];
  for (const { kind, body } of universal) {
    const meta = PROMPT_META[kind];
    lines.push(`=== ${meta.label.toUpperCase()} (UNIVERSAL) ===`);
    if (meta.filename) {
      lines.push(`Target file: ${folder}${meta.filename} — ${meta.target}`);
    } else {
      lines.push(`Target: ${meta.target}`);
    }
    lines.push(body || "(empty)");
    lines.push(``);
  }

  for (const kind of LIBRARY_PROMPT_KINDS) {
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

// ---------------------------------------------------------------------------
// Nano Banana universal pipeline prompts
// The guided "New moulding" workflow in Admin uses these. Versions edited in
// the admin are remembered per-browser via localStorage; defaults live here.
// ---------------------------------------------------------------------------

/** Where the admin opens Nano Banana (Google's image model) with a photo. */
export const NANO_BANANA_URL = "https://gemini.google.com/";

export interface PipelinePrompts {
  rail: string;
  depth: string;
  metadata: string;
}

export const UNIVERSAL_PIPELINE_PROMPTS: PipelinePrompts = {
  rail: `From the exact picture frame moulding shown in the reference image, generate one perfectly straight, flat, orthographic top-down horizontal segment running edge-to-edge from the left border to the right border. Faithfully copy only the exact pattern, colors, texture, finish, and profile width seen in the reference image. Do NOT add any extra inner ridge, trim, lip, bevel, beading, or border that does not exist in the reference image. Keep the top outer edge and bottom inner edge strictly straight, parallel, and horizontal. Make the left and right edges seamlessly tileable. Remove all background, text, shadows, and perspective distortion. Solid pure white #FFFFFF background only outside the edges, with soft even diffused studio lighting. Wide 4:1 aspect ratio.`,
  depth: `Convert this exact straight frame moulding image into a pixel-aligned grayscale height/relief map. Do not add, remove, or invent any patterns, borders, ridges, or beads—only convert the exact existing surface geometry into height values. Deepest grooves and recessed areas should be dark grey/black; highest raised surfaces and ridges should be bright grey/pure white. Smooth transitions, purely grayscale, no cast shadows, flat orthographic view, same 4:1 aspect ratio.`,
  metadata: `You are the catalogue assistant for BAAQI, a bespoke picture-framing studio in Lahore. Study the picture-frame moulding shown in the reference image and describe it as strict JSON that a computer will parse directly.

TASK
Return exactly ONE JSON object with these eight fields, no extra keys and no commentary.

FIELD GUIDE
- "name": Marketing name for this exact moulding in Title Case English, e.g. "Woven Gold Tile". Base it on the carving pattern and the colour/finish you can see.
- "nameUrdu": The same name rendered naturally in Urdu script, e.g. "بُناوٹ سونہری ٹائل".
- "familyName": The carving-pattern family this moulding belongs to, Title Case English, e.g. "Woven Tile", "Baroque Scroll", "Filigree Bevel". Mouldings sharing one carving belong to one family.
- "familyNameUrdu": The family name in Urdu script, e.g. "بُناوٹ", "نقشِ کہن".
- "finishTag": Short colour/finish label, Title Case English, max 3 words, e.g. "Woven Gold", "Antique Bronze".
- "subtitle": One evocative sentence (max 120 characters) for a heritage framing catalogue.
- "sku": Suggested internal SKU, uppercase, no spaces, max 12 characters, in the style "ZZ26A-GL".
- "faceWidthMm": Your best estimate of the visible moulding face width as a whole number of millimetres (integer, 20-120).

RULES
- Output ONLY the JSON object - no markdown fences, no explanation, no trailing commas.
- Describe only what is visible in the reference image. Never invent carvings or details that are not there.
- English fields use plain ASCII; Urdu fields use Urdu script only.
- If the carving resembles a known family style (woven, scroll, filigree, bevel, distressed), reuse that family word in "familyName".

EXAMPLE
For a gold moulding with a woven basketweave carving, the correct output is:
{
  "name": "Woven Gold Tile",
  "nameUrdu": "بُناوٹ سونہری ٹائل",
  "familyName": "Woven Tile",
  "familyNameUrdu": "بُناوٹ",
  "finishTag": "Woven Gold",
  "subtitle": "Hand-finished woven texture in warm antique gold for heritage portraits.",
  "sku": "ZZ26A-GL",
  "faceWidthMm": 44
}`,
};

export const PIPELINE_PROMPTS_STORAGE_KEY = "baaqi_pipeline_prompts_v1";

/** Load any admin-edited copies of the universal pipeline prompts. */
export function loadPipelinePrompts(): PipelinePrompts | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PIPELINE_PROMPTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PipelinePrompts>;
    const next: PipelinePrompts = { ...UNIVERSAL_PIPELINE_PROMPTS };
    if (typeof parsed.rail === "string" && parsed.rail.trim()) next.rail = parsed.rail;
    if (typeof parsed.depth === "string" && parsed.depth.trim()) next.depth = parsed.depth;
    if (typeof parsed.metadata === "string" && parsed.metadata.trim())
      next.metadata = parsed.metadata;
    return next;
  } catch {
    return null;
  }
}

/** Remember admin-edited universal pipeline prompts in this browser. */
export function savePipelinePrompts(p: PipelinePrompts): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PIPELINE_PROMPTS_STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage quota errors
  }
}

export interface MouldingMetadata {
  name: string;
  nameUrdu: string;
  familyName: string;
  familyNameUrdu: string;
  finishTag: string;
  subtitle: string;
  sku: string;
  faceWidthMm: number | null;
}

export type MouldingMetadataResult =
  | { ok: true; value: MouldingMetadata; ignored: string[] }
  | { ok: false; error: string };

const METADATA_FIELDS = new Set([
  "name",
  "nameUrdu",
  "familyName",
  "familyNameUrdu",
  "finishTag",
  "subtitle",
  "sku",
  "faceWidthMm",
]);

/**
 * Parse the JSON object Nano Banana returns from the names-and-details prompt.
 * Tolerates markdown fences and leading/trailing prose around the object.
 */
export function parseMouldingMetadata(raw: string): MouldingMetadataResult {
  const text = raw.trim();
  if (!text) {
    return { ok: false, error: "Paste the JSON Nano Banana returned first." };
  }
  const body = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    return {
      ok: false,
      error: "No JSON object found — paste the whole { … } block Nano Banana returned.",
    };
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(body.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return {
      ok: false,
      error: "Could not parse the JSON. Check that it is one complete object with commas between fields.",
    };
  }
  const str = (v: unknown, max: number) =>
    typeof v === "string" ? v.trim().slice(0, max) : "";

  let faceWidthMm: number | null = null;
  const rawWidth = parsed.faceWidthMm;
  if (typeof rawWidth === "number" && Number.isFinite(rawWidth)) {
    faceWidthMm = Math.max(10, Math.min(200, Math.round(rawWidth)));
  } else if (typeof rawWidth === "string" && rawWidth.trim()) {
    const n = Number.parseInt(rawWidth, 10);
    if (Number.isFinite(n)) faceWidthMm = Math.max(10, Math.min(200, n));
  }

  const value: MouldingMetadata = {
    name: str(parsed.name, 120),
    nameUrdu: str(parsed.nameUrdu, 120),
    familyName: str(parsed.familyName, 80),
    familyNameUrdu: str(parsed.familyNameUrdu, 80),
    finishTag: str(parsed.finishTag, 60),
    subtitle: str(parsed.subtitle, 280),
    sku: str(parsed.sku, 60),
    faceWidthMm,
  };

  if (!value.name && !value.finishTag && !value.familyName) {
    return {
      ok: false,
      error:
        "The JSON is missing the expected fields (name, finishTag, familyName).",
    };
  }

  const ignored = Object.keys(parsed).filter((k) => !METADATA_FIELDS.has(k));
  return { ok: true, value, ignored };
}
