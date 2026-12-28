// ---------------------------------------------------------------------------
// Nano Banana universal pipeline prompts
// The guided "New moulding" workflow in Admin uses these. They are the studio
// defaults, maintained in code (src/lib/prompt-templates.ts) — there is no
// per-moulding prompt library or prompt-editing UI.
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
Return exactly ONE JSON object with these eleven fields, no extra keys and no commentary.

FIELD GUIDE
- "name": Marketing name for this exact moulding in Title Case English, e.g. "Woven Gold Tile". Base it on the carving pattern and the colour/finish you can see.
- "nameUrdu": The same name rendered naturally in Urdu script, e.g. "بُناوٹ سونہری ٹائل".
- "familyName": The carving-pattern family this moulding belongs to, Title Case English, e.g. "Woven Tile", "Baroque Scroll", "Filigree Bevel". Mouldings sharing one carving belong to one family.
- "familyNameUrdu": The family name in Urdu script, e.g. "بُناوٹ", "نقشِ کہن".
- "finishTag": Short colour/finish label, Title Case English, max 3 words, e.g. "Woven Gold", "Antique Bronze".
- "accentHex": Main finish midtone as #RRGGBB. For two colours use the base colour here. Ignore the photo background, shadows and glare.
- "secondaryAccentHex": Second distinct finish as #RRGGBB (e.g. "#B88C42" for gold ornament on a black base). Use null for one finish, including tonal variations.
- "subtitle": One evocative sentence (max 120 characters) for a heritage framing catalogue.
- "sku": Suggested internal SKU, uppercase, no spaces, max 12 characters, in the style "ZZ26A-GL".
- "faceWidthMm": Your best estimate of the visible moulding face width as a whole number of millimetres (integer, 20-120).
- "profileDepthMm": Your best estimate of the moulding thickness / height projecting off the wall as a whole number of millimetres (integer, 12-60).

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
  "accentHex": "#B88C42",
  "secondaryAccentHex": null,
  "subtitle": "Hand-finished woven texture in warm antique gold for heritage portraits.",
  "sku": "ZZ26A-GL",
  "faceWidthMm": 44,
  "profileDepthMm": 24
}`,
};

/**
 * Build the Step 4 metadata prompt.
 * - When `lockedFamily` is provided, omits `familyName` / `familyNameUrdu` so
 *   Gemini cannot overwrite the family the user already picked.
 * - Otherwise (creating a new family), includes all 11 fields and injects the
 *   existing families list so the AI proposes a distinct, consistent family.
 */
export function buildMetadataPrompt(
  families: Array<{ name: string; urduName?: string | null }>,
  lockedFamily?: { name: string; urduName?: string | null; id?: string } | null,
  mouldings: Array<{ id: string; familyId: string; name: string; nameUrdu: string | null; finishTag: string }> = [],
  editingId?: string
): string {
  if (lockedFamily) {
    const siblings = mouldings
      .filter((m) => m.familyId === lockedFamily.id && m.id !== editingId)
      .map(({ name, nameUrdu, finishTag }) => ({ name, nameUrdu, finishTag }));
    const famLabel = lockedFamily.urduName
      ? `"${lockedFamily.name}" (${lockedFamily.urduName})`
      : `"${lockedFamily.name}"`;
    return `You are the catalogue assistant for BAAQI, a bespoke picture-framing studio in Lahore. Study the picture-frame moulding shown in the reference image and describe it as strict JSON that a computer will parse directly.

CONTEXT
- This moulding is a new colour/finish variant inside the ALREADY SELECTED family: ${famLabel}.
- Do NOT include or suggest "familyName" or "familyNameUrdu" — the family is already locked.
- Existing names in this family (reference data only): ${JSON.stringify(siblings)}
- Follow the family naming style. Choose distinct English and Urdu names and a distinct finishTag. Avoid duplicates even with different capitalization.

TASK
Return exactly ONE JSON object with these nine fields, no extra keys and no commentary.

FIELD GUIDE
- "name": Marketing name for this exact moulding in Title Case English, e.g. "Woven Gold Tile". Base it on the carving pattern and the colour/finish you can see.
- "nameUrdu": The same name rendered naturally in Urdu script, e.g. "بُناوٹ سونہری ٹائل".
- "finishTag": Short colour/finish label, Title Case English, max 3 words, e.g. "Woven Gold", "Antique Bronze".
- "accentHex": Main finish midtone as #RRGGBB. For two colours use the base colour here. Ignore the photo background, shadows and glare.
- "secondaryAccentHex": Second distinct finish as #RRGGBB (e.g. "#B88C42" for gold ornament on a black base). Use null for one finish, including tonal variations.
- "subtitle": One evocative sentence (max 120 characters) for a heritage framing catalogue.
- "sku": Suggested internal SKU, uppercase, no spaces, max 12 characters, in the style "ZZ26A-GL".
- "faceWidthMm": Your best estimate of the visible moulding face width as a whole number of millimetres (integer, 20-120).
- "profileDepthMm": Your best estimate of the moulding thickness / height projecting off the wall as a whole number of millimetres (integer, 12-60).

RULES
- Output ONLY the JSON object - no markdown fences, no explanation, no trailing commas.
- Describe only what is visible in the reference image. Never invent carvings or details that are not there.
- English fields use plain ASCII; Urdu fields use Urdu script only.

EXAMPLE
For a gold moulding in the "Woven Tile" family, the correct output is:
{
  "name": "Woven Gold Tile",
  "nameUrdu": "بُناوٹ سونہری ٹائل",
  "finishTag": "Woven Gold",
  "accentHex": "#B88C42",
  "secondaryAccentHex": null,
  "subtitle": "Hand-finished woven texture in warm antique gold for heritage portraits.",
  "sku": "ZZ26A-GL",
  "faceWidthMm": 44,
  "profileDepthMm": 24
}`;
  }

  if (!families.length) return UNIVERSAL_PIPELINE_PROMPTS.metadata;
  const list = families
    .map((f) => (f.urduName ? `"${f.name}" (${f.urduName})` : `"${f.name}"`))
    .join(", ");
  const existingBlock = `- EXISTING FAMILIES: [${list}]
- This moulding is for a NEW carving family, so propose a distinct concise Title Case English "familyName" and its Urdu equivalent "familyNameUrdu" (do not reuse an existing family unless it truly matches).`;
  return UNIVERSAL_PIPELINE_PROMPTS.metadata.replace(
    '- If the carving resembles a known family style (woven, scroll, filigree, bevel, distressed), reuse that family word in "familyName".',
    existingBlock
  );
}

export interface MouldingMetadata {
  name: string;
  nameUrdu: string;
  familyName: string;
  familyNameUrdu: string;
  finishTag: string;
  accentHex?: string;
  secondaryAccentHex?: string | null;
  subtitle: string;
  sku: string;
  faceWidthMm: number | null;
  profileDepthMm: number | null;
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
  "accentHex",
  "secondaryAccentHex",
  "subtitle",
  "sku",
  "faceWidthMm",
  "profileDepthMm",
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

  let profileDepthMm: number | null = null;
  const rawDepth = parsed.profileDepthMm;
  if (typeof rawDepth === "number" && Number.isFinite(rawDepth)) {
    profileDepthMm = Math.max(1, Math.min(200, Math.round(rawDepth)));
  } else if (typeof rawDepth === "string" && rawDepth.trim()) {
    const n = Number.parseInt(rawDepth, 10);
    if (Number.isFinite(n)) profileDepthMm = Math.max(1, Math.min(200, n));
  }

  const accent = typeof parsed.accentHex === "string" ? parsed.accentHex.trim() : "";
  if (accent && !/^#[0-9a-f]{6}$/i.test(accent)) {
    return { ok: false, error: "Use a six-digit accentHex such as #B88C42 or omit it for automatic sampling." };
  }

  const second = parsed.secondaryAccentHex;
  if (second != null && (typeof second !== "string" || !/^#[0-9a-f]{6}$/i.test(second.trim()))) {
    return { ok: false, error: "Use a six-digit secondaryAccentHex such as #B88C42 or null for one colour." };
  }

  const value: MouldingMetadata = {
    accentHex: accent || undefined,
    secondaryAccentHex: typeof second === "string" ? second.trim() : second,
    name: str(parsed.name, 120),
    nameUrdu: str(parsed.nameUrdu, 120),
    familyName: str(parsed.familyName, 80),
    familyNameUrdu: str(parsed.familyNameUrdu, 80),
    finishTag: str(parsed.finishTag, 60),
    subtitle: str(parsed.subtitle, 280),
    sku: str(parsed.sku, 60),
    faceWidthMm,
    profileDepthMm,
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