"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import AdminShell from "@/components/admin/AdminShell";
import FrameCanvas from "@/components/FrameCanvas";
import FrameSwatch from "@/components/FrameSwatch";
import {
  PROMPT_META,
  LIBRARY_PROMPT_KINDS,
  buildAiKit,
  loadPipelinePrompts,
  savePipelinePrompts,
  UNIVERSAL_PIPELINE_PROMPTS,
  NANO_BANANA_URL,
  parseMouldingMetadata,
  type PromptKind,
  type PipelinePrompts,
} from "@/lib/prompt-templates";
import type {
  AdminFramesData,
  AdminMoulding,
  FrameAssetKind,
} from "@/lib/admin-client-types";

type SizeRuleDraft = {
  sizeId: string;
  sizeCode: string;
  sizeLabel: string;
  isAvailable: boolean;
  isInStock: boolean;
  emptyPrice: string;
  framedPrice: string;
  baseEmptyPricePkr: number;
  baseFramedPricePkr: number;
};

type MouldingDraft = {
  name: string;
  nameUrdu: string;
  sku: string;
  subtitle: string;
  finishTag: string;
  familyId: string;
  renderMode: "MITER_RAIL" | "CORNER_CAP";
  filterCss: string;
  faceWidthMm: string;
  rabbetDepthMm: string;
  accentHex: string;
  sortOrder: string;
  isActive: boolean;
  isInStock: boolean;
  sizeRules: SizeRuleDraft[];
};

type PromptsDraft = Record<PromptKind, string>;

const EMPTY_PROMPTS: PromptsDraft = { RAIL: "", DEPTH: "", CORNER: "", NEGATIVE: "" };
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function toDraft(m: AdminMoulding): MouldingDraft {
  return {
    name: m.name,
    nameUrdu: m.nameUrdu ?? "",
    sku: m.sku ?? "",
    subtitle: m.subtitle,
    finishTag: m.finishTag,
    familyId: m.familyId,
    renderMode: m.renderMode,
    filterCss: m.filterCss || "none",
    faceWidthMm: String(m.faceWidthMm),
    rabbetDepthMm: String(m.rabbetDepthMm),
    accentHex: m.accentHex,
    sortOrder: String(m.sortOrder),
    isActive: m.isActive,
    isInStock: m.isInStock,
    sizeRules: m.sizeRules.map((r) => ({
      sizeId: r.sizeId,
      sizeCode: r.sizeCode,
      sizeLabel: r.sizeLabel,
      isAvailable: r.isAvailable,
      isInStock: r.isInStock,
      emptyPrice: r.emptyPricePkr != null ? String(r.emptyPricePkr) : "",
      framedPrice: r.framedPricePkr != null ? String(r.framedPricePkr) : "",
      baseEmptyPricePkr: r.baseEmptyPricePkr,
      baseFramedPricePkr: r.baseFramedPricePkr,
    })),
  };
}

function toPrompts(m: AdminMoulding): PromptsDraft {
  return { ...EMPTY_PROMPTS, ...m.prompts };
}

function parseWholeNumber(value: string, label: string): number {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${label} must be a whole number.`);
  }
  return Number.parseInt(trimmed, 10);
}

function parseOptionalPrice(value: string, label: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${label} must be a whole PKR amount or left blank.`);
  }
  return Number.parseInt(trimmed, 10);
}

const fieldClass =
  "w-full min-h-11 border border-[var(--ink)]/20 px-3 py-2 font-sans-ui text-sm bg-white focus:outline-none focus:border-[var(--ink)]";
const labelClass = "block font-sans-ui text-xs space-y-1.5";
const labelTextClass = "font-medium text-[var(--ink)]";

const NEW_MOULDING_DEFAULTS = {
  name: "",
  nameUrdu: "",
  familyId: "",
  newFamilyName: "",
  newFamilyUrdu: "",
  finishTag: "",
  subtitle: "",
  sku: "",
  renderMode: "MITER_RAIL" as "MITER_RAIL" | "CORNER_CAP",
  faceWidthMm: "44",
  rabbetDepthMm: "18",
  accentHex: "#7b5a34",
};

async function fetchFrames(): Promise<{
  data?: AdminFramesData;
  error?: string;
}> {
  try {
    const res = await fetch("/api/admin/frames", { cache: "no-store" });
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      data?: AdminFramesData;
      error?: string;
    };
    if (!res.ok || !body.ok || !body.data) {
      return { error: body.error || "Could not load the frame library." };
    }
    return { data: body.data };
  } catch {
    return { error: "Network error while loading the frame library." };
  }
}

function PipelineStepBadge({ n }: { n: number }) {
  return (
    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-[var(--paper)] font-sans-ui text-xs font-semibold">
      {n}
    </span>
  );
}

function PipelinePromptBox({
  id,
  label,
  value,
  onChange,
  copied,
  onCopy,
  onReset,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  copied: boolean;
  onCopy: () => void;
  onReset: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="font-sans-ui text-xs font-medium text-[var(--ink)]">
          {label}
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex min-h-9 items-center border border-[var(--ink)]/15 bg-white px-3 font-sans-ui text-xs font-medium hover:bg-[var(--stone)]"
          >
            {copied ? "Copied" : "Copy prompt"}
          </button>
          <button
            type="button"
            onClick={onReset}
            title="Reset this prompt to the studio default"
            className="inline-flex min-h-9 items-center font-sans-ui text-xs text-[var(--ink-soft)] underline hover:text-[var(--ink)]"
          >
            Reset
          </button>
        </div>
      </div>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={5}
        className="w-full resize-y border border-[var(--ink)]/20 bg-white px-3 py-2 font-sans-ui text-xs leading-relaxed focus:border-[var(--ink)] focus:outline-none"
      />
    </div>
  );
}

function PipelineSpriteSlot({
  label,
  hint,
  file,
  onPick,
  onClear,
}: {
  label: string;
  hint: string;
  file: { file: File; url: string } | null;
  onPick: (file: File | undefined) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {file && (
        <>
          <img
            src={file.url}
            alt={`${label} generated image preview`}
            className="h-12 w-16 border border-[var(--ink)]/15 bg-white object-contain"
          />
          <span className="max-w-[220px] truncate font-sans-ui text-xs text-[var(--ink)]">
            {file.file.name}
          </span>
          <button
            type="button"
            onClick={onClear}
            className="font-sans-ui text-xs text-[var(--ink-soft)] underline hover:text-[var(--accent)]"
          >
            Remove
          </button>
        </>
      )}
      {!file && (
        <p className="font-sans-ui text-xs text-[var(--ink-soft)]">{hint}</p>
      )}
      <label className="inline-flex min-h-11 cursor-pointer items-center border border-[var(--ink)]/20 bg-white px-3 font-sans-ui text-xs font-medium hover:bg-[var(--stone)]">
        {file ? "Replace generated image" : "Choose generated image"}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => onPick(e.target.files?.[0])}
        />
      </label>
    </div>
  );
}

export default function FrameAdminClient() {
  const [data, setData] = useState<AdminFramesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<MouldingDraft | null>(null);
  const [prompts, setPrompts] = useState<PromptsDraft>(EMPTY_PROMPTS);
  const [search, setSearch] = useState("");

  const [busyAsset, setBusyAsset] = useState<FrameAssetKind | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingPrompts, setSavingPrompts] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [newMoulding, setNewMoulding] = useState(NEW_MOULDING_DEFAULTS);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Nano Banana guided pipeline state
  const [pipePrompts, setPipePrompts] = useState<PipelinePrompts>(
    UNIVERSAL_PIPELINE_PROMPTS
  );
  const [refPhoto, setRefPhoto] = useState<{ url: string; name: string } | null>(
    null
  );
  const [railFile, setRailFile] = useState<{ file: File; url: string } | null>(
    null
  );
  const [depthFile, setDepthFile] = useState<{ file: File; url: string } | null>(
    null
  );
  const [metaText, setMetaText] = useState("");
  const [metaResult, setMetaResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    const saved = loadPipelinePrompts();
    if (!saved) return;
    const id = window.requestAnimationFrame(() => setPipePrompts(saved));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const setPipePrompt = (key: keyof PipelinePrompts, value: string) => {
    setPipePrompts((prev) => {
      const next = { ...prev, [key]: value };
      savePipelinePrompts(next);
      return next;
    });
  };

  const resetPipePrompt = (key: keyof PipelinePrompts) => {
    setPipePrompts((prev) => {
      const next = { ...prev, [key]: UNIVERSAL_PIPELINE_PROMPTS[key] };
      savePipelinePrompts(next);
      return next;
    });
  };

  const pickRefPhoto = (file?: File) => {
    if (!file) return;
    if (refPhoto) URL.revokeObjectURL(refPhoto.url);
    setRefPhoto({ url: URL.createObjectURL(file), name: file.name });
  };

  const removeRefPhoto = () => {
    if (refPhoto) URL.revokeObjectURL(refPhoto.url);
    setRefPhoto(null);
  };

  const pickSprite = (key: "rail" | "depth", file: File | undefined) => {
    if (!file) return;
    if (key === "rail") {
      if (railFile) URL.revokeObjectURL(railFile.url);
      setRailFile({ file, url: URL.createObjectURL(file) });
    } else {
      if (depthFile) URL.revokeObjectURL(depthFile.url);
      setDepthFile({ file, url: URL.createObjectURL(file) });
    }
  };

  const clearSprite = (key: "rail" | "depth") => {
    if (key === "rail") {
      if (railFile) URL.revokeObjectURL(railFile.url);
      setRailFile(null);
    } else {
      if (depthFile) URL.revokeObjectURL(depthFile.url);
      setDepthFile(null);
    }
  };

  const resetPipeline = () => {
    if (refPhoto) URL.revokeObjectURL(refPhoto.url);
    if (railFile) URL.revokeObjectURL(railFile.url);
    if (depthFile) URL.revokeObjectURL(depthFile.url);
    setRefPhoto(null);
    setRailFile(null);
    setDepthFile(null);
    setMetaText("");
    setMetaResult(null);
  };

  const applyMetadataFromText = () => {
    const result = parseMouldingMetadata(metaText);
    if (!result.ok) {
      setMetaResult({ ok: false, message: result.error });
      return;
    }
    const md = result.value;
    const famLower = md.familyName.toLowerCase().trim();
    const existing = famLower
      ? (data?.families ?? []).find(
          (f) => f.name.trim().toLowerCase() === famLower
        )
      : undefined;
    setNewMoulding((prev) => ({
      ...prev,
      name: md.name || prev.name,
      nameUrdu: md.nameUrdu || prev.nameUrdu,
      finishTag: md.finishTag || prev.finishTag,
      subtitle: md.subtitle || prev.subtitle,
      sku: md.sku || prev.sku,
      faceWidthMm: md.faceWidthMm ? String(md.faceWidthMm) : prev.faceWidthMm,
      familyId: existing?.id ?? "",
      newFamilyName: existing
        ? ""
        : md.familyName || prev.newFamilyName,
      newFamilyUrdu: existing
        ? ""
        : md.familyNameUrdu || prev.newFamilyUrdu,
    }));
    const filled: string[] = [];
    if (md.name) filled.push("name");
    if (md.finishTag) filled.push("finish");
    if (md.familyName || existing) filled.push("family");
    if (md.nameUrdu) filled.push("Urdu name");
    if (md.subtitle) filled.push("subtitle");
    if (md.sku) filled.push("SKU");
    if (md.faceWidthMm) filled.push("face width");
    const familyNote = existing
      ? `Matched existing family “${existing.name}”.`
      : md.familyName
      ? "A new family will be created."
      : "";
    const ignoredNote = result.ignored.length
      ? `Ignored: ${result.ignored.join(", ")}.`
      : "";
    setMetaResult({
      ok: true,
      message: `Filled ${filled.join(", ") || "nothing"}. ${familyNote} ${ignoredNote}`.trim(),
    });
  };

  const [editingFamilyId, setEditingFamilyId] = useState<string | null>(null);
  const [familyDraft, setFamilyDraft] = useState({ name: "", urduName: "" });
  const [familyBusy, setFamilyBusy] = useState(false);

  const flash = useCallback((tone: "ok" | "error", text: string) => {
    setNotice({ tone, text });
  }, []);

  const applyMoulding = useCallback((m: AdminMoulding | null) => {
    if (!m) {
      setSelectedId(null);
      setDraft(null);
      setPrompts(EMPTY_PROMPTS);
      return;
    }
    setSelectedId(m.id);
    setDraft(toDraft(m));
    setPrompts(toPrompts(m));
  }, []);

  const applyLoadedFrames = useCallback(
    (frames: AdminFramesData) => {
      setData(frames);
      const wanted =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("moulding")
          : null;
      const first =
        frames.mouldings.find((m) => m.id === wanted) ??
        frames.mouldings[0] ??
        null;
      applyMoulding(first);
    },
    [applyMoulding]
  );

  const loadFrames = useCallback(async () => {
    const result = await fetchFrames();
    if (result.error || !result.data) {
      setPageError(result.error || "Could not load the frame library.");
      setLoading(false);
      return;
    }
    applyLoadedFrames(result.data);
    setPageError(null);
    setLoading(false);
  }, [applyLoadedFrames]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const result = await fetchFrames();
      if (cancelled) return;
      if (result.error || !result.data) {
        setPageError(result.error || "Could not load the frame library.");
        setLoading(false);
        return;
      }
      applyLoadedFrames(result.data);
      setLoading(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [applyLoadedFrames]);

  const selected = useMemo(
    () => data?.mouldings.find((m) => m.id === selectedId) ?? null,
    [data, selectedId]
  );

  const familiesWithMouldings = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.families
      .map((family) => ({
        family,
        mouldings: data.mouldings.filter(
          (m) =>
            m.familyId === family.id &&
            (!q ||
              m.name.toLowerCase().includes(q) ||
              m.finishTag.toLowerCase().includes(q) ||
              (m.sku ?? "").toLowerCase().includes(q))
        ),
      }))
      .filter((group) => group.mouldings.length > 0);
  }, [data, search]);

  const livePreviewSkin = useMemo(() => {
    if (!selected?.previewSkin || !draft) return null;
    return {
      ...selected.previewSkin,
      name: draft.name || selected.previewSkin.name,
      subtitle: draft.subtitle,
      finishTag: draft.finishTag || selected.previewSkin.finishTag,
      filterCss: draft.filterCss.trim() || "none",
      faceWidthMm: Number.parseInt(draft.faceWidthMm, 10) || selected.previewSkin.faceWidthMm,
      accentHex: HEX_RE.test(draft.accentHex) ? draft.accentHex : selected.previewSkin.accentHex,
    };
  }, [selected, draft]);

  const previewSize = data?.sizes[1] ?? data?.sizes[0] ?? null;

  const handleSelect = (m: AdminMoulding) => {
    applyMoulding(m);
    setNotice(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const faceWidthMm = Number.parseInt(newMoulding.faceWidthMm, 10);
    const rabbetDepthMm = Number.parseInt(newMoulding.rabbetDepthMm, 10);
    if (!newMoulding.name.trim() || !newMoulding.finishTag.trim()) {
      setCreateError("Name and finish are required.");
      return;
    }
    if (!newMoulding.familyId && !newMoulding.newFamilyName.trim()) {
      setCreateError("Choose an existing family or type a new family name.");
      return;
    }
    if (!Number.isFinite(faceWidthMm) || !Number.isFinite(rabbetDepthMm)) {
      setCreateError("Face width and rabbet depth must be whole millimetres.");
      return;
    }
    setCreateBusy(true);
    try {
      const previousIds = new Set((data?.mouldings ?? []).map((m) => m.id));
      const res = await fetch("/api/admin/frames", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newMoulding.name.trim(),
          nameUrdu: newMoulding.nameUrdu.trim() || undefined,
          familyId: newMoulding.familyId || undefined,
          newFamilyName: newMoulding.familyId
            ? undefined
            : newMoulding.newFamilyName.trim(),
          newFamilyUrdu: newMoulding.familyId
            ? undefined
            : newMoulding.newFamilyUrdu.trim() || undefined,
          finishTag: newMoulding.finishTag.trim(),
          subtitle: newMoulding.subtitle.trim() || undefined,
          sku: newMoulding.sku.trim() || undefined,
          renderMode: newMoulding.renderMode,
          faceWidthMm,
          rabbetDepthMm,
          accentHex: newMoulding.accentHex,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: AdminFramesData;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.data) {
        setCreateError(body.error || "Could not create the moulding.");
        return;
      }
      const created =
        body.data.mouldings.find((m) => !previousIds.has(m.id)) ?? null;
      let finalData = body.data;
      const uploadedSprites: string[] = [];
      const failedSprites: string[] = [];
      if (created) {
        const uploadSprite = async (kind: "rail" | "depth", file: File) => {
          const form = new FormData();
          form.append("file", file);
          const r = await fetch(
            `/api/admin/frames/${created.id}/assets/${kind}`,
            { method: "POST", body: form }
          );
          const b = (await r.json().catch(() => ({}))) as {
            ok?: boolean;
            data?: AdminFramesData;
            error?: string;
          };
          if (!r.ok || !b.ok || !b.data) {
            failedSprites.push(kind);
            return;
          }
          finalData = b.data;
          uploadedSprites.push(kind);
        };
        try {
          if (railFile) await uploadSprite("rail", railFile.file);
          if (depthFile) await uploadSprite("depth", depthFile.file);
        } catch {
          failedSprites.push("sprite");
        }
      }
      setData(finalData);
      const updated =
        finalData.mouldings.find((m) => m.id === created?.id) ??
        finalData.mouldings[0] ??
        null;
      applyMoulding(updated);
      setCreating(false);
      setNewMoulding(NEW_MOULDING_DEFAULTS);
      resetPipeline();
      const displayName = updated?.name ?? created?.name ?? "moulding";
      if (failedSprites.length > 0) {
        flash(
          "error",
          `Created ${displayName}, but the ${failedSprites.join(
            " + "
          )} upload failed — retry it from the asset cards below.`
        );
        return;
      }
      flash(
        "ok",
        uploadedSprites.length > 0
          ? `Created ${displayName} and uploaded ${uploadedSprites.join(
              " + "
            )} sprite${uploadedSprites.length > 1 ? "s" : ""}. It is live in the Studio.`
          : `Created ${displayName}. Upload its rail sprite to publish it in the Studio.`
      );
    } catch {
      setCreateError("Network error while creating the moulding.");
    } finally {
      setCreateBusy(false);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !draft) return;
    setNotice(null);
    let faceWidthMm: number;
    let rabbetDepthMm: number;
    let sortOrder: number;
    const sizeRules: Array<{
      sizeId: string;
      isAvailable: boolean;
      isInStock: boolean;
      emptyPricePkr: number | null;
      framedPricePkr: number | null;
    }> = [];
    try {
      faceWidthMm = parseWholeNumber(draft.faceWidthMm, "Face width");
      rabbetDepthMm = parseWholeNumber(draft.rabbetDepthMm, "Rabbet depth");
      sortOrder = parseWholeNumber(draft.sortOrder, "Sort order");
      for (const rule of draft.sizeRules) {
        sizeRules.push({
          sizeId: rule.sizeId,
          isAvailable: rule.isAvailable,
          isInStock: rule.isInStock,
          emptyPricePkr: parseOptionalPrice(
            rule.emptyPrice,
            `${rule.sizeCode} empty frame price`
          ),
          framedPricePkr: parseOptionalPrice(
            rule.framedPrice,
            `${rule.sizeCode} framed print price`
          ),
        });
      }
    } catch (err) {
      flash("error", err instanceof Error ? err.message : "Check the form values.");
      return;
    }
    if (!draft.name.trim() || !draft.finishTag.trim()) {
      flash("error", "Name and finish are required.");
      return;
    }
    if (!HEX_RE.test(draft.accentHex.trim())) {
      flash("error", "Accent colour must be a hex value like #7b5a34.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/frames/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name.trim(),
          nameUrdu: draft.nameUrdu.trim(),
          sku: draft.sku.trim(),
          subtitle: draft.subtitle.trim(),
          finishTag: draft.finishTag.trim(),
          familyId: draft.familyId,
          renderMode: draft.renderMode,
          filterCss: draft.filterCss.trim() || "none",
          faceWidthMm,
          rabbetDepthMm,
          accentHex: draft.accentHex.trim(),
          sortOrder,
          isActive: draft.isActive,
          isInStock: draft.isInStock,
          sizeRules,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: AdminFramesData;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.data) {
        flash("error", body.error || "Could not save the moulding.");
        return;
      }
      setData(body.data);
      const updated = body.data.mouldings.find((m) => m.id === selected.id);
      if (updated) {
        setDraft(toDraft(updated));
        setSelectedId(updated.id);
      }
      flash("ok", "Moulding details and stock saved. Storefront updated.");
    } catch {
      flash("error", "Network error while saving the moulding.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selected) return;
    if (selected.orderItemCount > 0) {
      flash(
        "error",
        "This moulding belongs to existing orders and cannot be deleted. Set it inactive instead."
      );
      return;
    }
    const confirmed = window.confirm(
      `Delete "${selected.name}" and its uploaded sprites? This cannot be undone.`
    );
    if (!confirmed) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/frames/${selected.id}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: AdminFramesData;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.data) {
        flash("error", body.error || "Could not delete the moulding.");
        return;
      }
      setData(body.data);
      applyMoulding(body.data.mouldings[0] ?? null);
      flash("ok", `Deleted ${selected.name}.`);
    } catch {
      flash("error", "Network error while deleting the moulding.");
    } finally {
      setDeleting(false);
    }
  };

  const handleAssetUpload = async (
    kind: FrameAssetKind,
    file: File | undefined
  ) => {
    if (!selected || !file) return;
    setNotice(null);
    setBusyAsset(kind);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(
        `/api/admin/frames/${selected.id}/assets/${kind}`,
        { method: "POST", body: form }
      );
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: AdminFramesData;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.data) {
        flash("error", body.error || `Could not upload the ${kind} sprite.`);
        return;
      }
      setData(body.data);
      flash("ok", `${kind[0].toUpperCase()}${kind.slice(1)} sprite uploaded. Storefront updated.`);
    } catch {
      flash("error", `Network error while uploading the ${kind} sprite.`);
    } finally {
      setBusyAsset(null);
    }
  };

  const handleAssetRemove = async (kind: FrameAssetKind) => {
    if (!selected) return;
    const confirmed = window.confirm(`Remove the ${kind} sprite from ${selected.name}?`);
    if (!confirmed) return;
    setBusyAsset(kind);
    try {
      const res = await fetch(
        `/api/admin/frames/${selected.id}/assets/${kind}`,
        { method: "DELETE" }
      );
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: AdminFramesData;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.data) {
        flash("error", body.error || `Could not remove the ${kind} sprite.`);
        return;
      }
      setData(body.data);
      flash("ok", `${kind[0].toUpperCase()}${kind.slice(1)} sprite removed.`);
    } catch {
      flash("error", `Network error while removing the ${kind} sprite.`);
    } finally {
      setBusyAsset(null);
    }
  };

  const handleSavePrompts = async () => {
    if (!selected) return;
    setSavingPrompts(true);
    try {
      const res = await fetch(`/api/admin/frames/${selected.id}/prompts`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompts }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: AdminFramesData;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.data) {
        flash("error", body.error || "Could not save prompts.");
        return;
      }
      setData(body.data);
      const updated = body.data.mouldings.find((m) => m.id === selected.id);
      if (updated) setPrompts(toPrompts(updated));
      flash("ok", "Prompt library saved.");
    } catch {
      flash("error", "Network error while saving prompts.");
    } finally {
      setSavingPrompts(false);
    }
  };

  const handleCopy = async (label: string, text: string) => {
    if (!text.trim()) {
      flash("error", "Nothing to copy yet — write or generate this prompt first.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => {
        setCopied((current) => (current === label ? null : current));
      }, 1800);
    } catch {
      flash("error", "Clipboard access was blocked by the browser.");
    }
  };

  const handleCopyAiKit = () => {
    if (!selected) return;
    const kit = buildAiKit(
      selected.slug,
      draft?.name || selected.name,
      prompts,
      Number.parseInt(draft?.faceWidthMm ?? "", 10) || selected.faceWidthMm
    );
    handleCopy("AI_KIT", kit);
  };

  const handleSaveFamily = async (familyId: string) => {
    if (!familyDraft.name.trim()) return;
    setFamilyBusy(true);
    try {
      const res = await fetch(`/api/admin/families/${familyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: familyDraft.name.trim(),
          urduName: familyDraft.urduName.trim() || null,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: AdminFramesData;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.data) {
        flash("error", body.error || "Could not update the family.");
        return;
      }
      setData(body.data);
      setEditingFamilyId(null);
      flash("ok", "Family updated.");
    } catch {
      flash("error", "Network error while updating the family.");
    } finally {
      setFamilyBusy(false);
    }
  };

  const updateRule = (
    sizeId: string,
    patch: Partial<SizeRuleDraft>
  ) => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            sizeRules: prev.sizeRules.map((r) =>
              r.sizeId === sizeId ? { ...r, ...patch } : r
            ),
          }
        : prev
    );
  };

  const assetKinds: Array<{
    kind: FrameAssetKind;
    title: string;
    target: string;
    url: string | null | undefined;
  }> = selected
    ? [
        {
          kind: "rail",
          title: "Rail sprite",
          target: "PNG · 2000 px wide strip · transparent",
          url: selected.railUrl,
        },
        {
          kind: "depth",
          title: "Depth map",
          target: "Grayscale PNG · same size as rail",
          url: selected.depthUrl,
        },
        {
          kind: "corner",
          title: "Corner sprite",
          target: "Square PNG ~1600 px · optional",
          url: selected.cornerUrl,
        },
      ]
    : [];

  return (
    <AdminShell
      heading="Frames & Mouldings"
      description="Upload rail, depth and corner sprites, tune stock and pricing, and keep the AI generative prompt library next to every moulding."
      actions={
        <button
          type="button"
          onClick={() => {
            setCreating((v) => !v);
            setCreateError(null);
            if (!creating && data?.families[0]) {
              setNewMoulding((prev) => ({
                ...prev,
                familyId: data.families[0].id,
              }));
            }
          }}
          aria-expanded={creating}
          className="min-h-11 px-4 bg-[var(--accent)] text-[var(--paper)] font-sans-ui text-sm font-medium hover:bg-[var(--accent-soft)] transition-colors"
        >
          {creating ? "Close new moulding form" : "New Moulding"}
        </button>
      }
    >
      {notice && (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={`font-sans-ui text-sm px-4 py-3 border ${
            notice.tone === "error"
              ? "bg-[var(--accent)]/5 border-[var(--accent)]/25 text-[var(--accent)]"
              : "bg-white border-[var(--ink)]/15 text-[var(--ink)]"
          }`}
        >
          {notice.text}
        </p>
      )}

      {creating && data && (
        <section className="bg-white border border-[var(--ink)]/15 p-5 md:p-6 space-y-4">
          <div>
            <h2 className="text-xl font-bold">New moulding</h2>
            <p className="font-sans-ui text-xs text-[var(--ink-soft)] mt-1">
              Creates the moulding, its size rules and starter prompts. Rail
              and depth sprites attached in the Nano Banana panel above upload
              automatically on create, so the moulding can go live immediately.
              It otherwise stays hidden from the Studio until a rail sprite is
              uploaded.
            </p>
          </div>
          {createError && (
            <p role="alert" className="font-sans-ui text-xs text-[var(--accent)]">
              {createError}
            </p>
          )}

          <section
            aria-labelledby="nano-pipeline-heading"
            className="border border-[var(--ink)]/15 bg-[var(--paper)] p-5 md:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-xl">
                <h3
                  id="nano-pipeline-heading"
                  className="font-sans-ui text-sm font-semibold uppercase tracking-[0.14em] text-[var(--ink)]"
                >
                  Clean &amp; name it with Nano Banana
                </h3>
                <p className="font-sans-ui text-xs text-[var(--ink-soft)] mt-1.5">
                  Guided steps that turn a workshop photo into sprite-ready
                  assets and catalogue details in Gemini (Nano Banana). Work the
                  steps in order, then review the form below before creating.
                  You can skip this panel entirely and fill the form by hand.
                </p>
              </div>
              <a
                href={NANO_BANANA_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 bg-[var(--ink)] px-4 font-sans-ui text-xs font-medium text-[var(--paper)] hover:opacity-90"
              >
                Open Nano Banana <span aria-hidden="true">↗</span>
              </a>
            </div>

            <ol className="space-y-6">
              <li className="space-y-3">
                <div className="flex items-center gap-3">
                  <PipelineStepBadge n={1} />
                  <h4 className="font-sans-ui text-sm font-semibold text-[var(--ink)]">
                    Start with your raw reference photo
                  </h4>
                </div>
                <p className="max-w-2xl font-sans-ui text-xs text-[var(--ink-soft)]">
                  Pick the unedited moulding photo you photographed in the
                  workshop. It stays on this screen — attach the same photo
                  inside Nano Banana with each prompt below.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  {refPhoto && (
                    <span className="flex items-center gap-3">
                      <img
                        src={refPhoto.url}
                        alt="Reference moulding photo preview"
                        className="h-16 w-20 border border-[var(--ink)]/15 bg-white object-contain"
                      />
                      <span className="max-w-[220px] truncate font-sans-ui text-xs text-[var(--ink)]">
                        {refPhoto.name}
                      </span>
                      <button
                        type="button"
                        onClick={removeRefPhoto}
                        className="font-sans-ui text-xs text-[var(--ink-soft)] underline hover:text-[var(--accent)]"
                      >
                        Remove
                      </button>
                    </span>
                  )}
                  <label className="inline-flex min-h-11 cursor-pointer items-center border border-[var(--ink)]/20 bg-white px-3 font-sans-ui text-xs font-medium hover:bg-[var(--stone)]">
                    {refPhoto ? "Replace photo" : "Choose raw photo"}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => pickRefPhoto(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </li>

              <li className="space-y-3">
                <div className="flex items-center gap-3">
                  <PipelineStepBadge n={2} />
                  <h4 className="font-sans-ui text-sm font-semibold text-[var(--ink)]">
                    Generate the straight rail sprite
                  </h4>
                </div>
                <ol className="max-w-2xl list-decimal space-y-1 pl-5 font-sans-ui text-xs text-[var(--ink-soft)]">
                  <li>Copy the prompt, then open Nano Banana with your raw photo.</li>
                  <li>
                    Paste the prompt, generate, and download the resulting image.
                  </li>
                  <li>Attach the downloaded image here.</li>
                </ol>
                <PipelinePromptBox
                  id="pipe-rail-prompt"
                  label="Universal straight rail prompt"
                  value={pipePrompts.rail}
                  onChange={(v) => setPipePrompt("rail", v)}
                  copied={copied === "PIPE_RAIL"}
                  onCopy={() => handleCopy("PIPE_RAIL", pipePrompts.rail)}
                  onReset={() => resetPipePrompt("rail")}
                />
                <p className="max-w-2xl font-sans-ui text-xs text-[var(--ink-soft)]">
                  Tip: a transparent PNG blends best in the Studio preview; a
                  white-background strip will appear solid in the render.
                </p>
                <PipelineSpriteSlot
                  label="Rail sprite"
                  hint="This becomes frames/<slug>/rail.png. The moulding appears in the Studio as soon as the sprite is saved."
                  file={railFile}
                  onPick={(f) => pickSprite("rail", f)}
                  onClear={() => clearSprite("rail")}
                />
              </li>

              <li className="space-y-3">
                <div className="flex items-center gap-3">
                  <PipelineStepBadge n={3} />
                  <h4 className="font-sans-ui text-sm font-semibold text-[var(--ink)]">
                    Generate the grayscale depth map <span className="font-normal text-[var(--ink-soft)]">(optional)</span>
                  </h4>
                </div>
                <ol className="max-w-2xl list-decimal space-y-1 pl-5 font-sans-ui text-xs text-[var(--ink-soft)]">
                  <li>
                    Copy the prompt, then run it in Nano Banana with your new
                    rail image (or the raw photo).
                  </li>
                  <li>Download the grayscale relief map and attach it here.</li>
                </ol>
                <PipelinePromptBox
                  id="pipe-depth-prompt"
                  label="Universal grayscale relief / depth prompt"
                  value={pipePrompts.depth}
                  onChange={(v) => setPipePrompt("depth", v)}
                  copied={copied === "PIPE_DEPTH"}
                  onCopy={() => handleCopy("PIPE_DEPTH", pipePrompts.depth)}
                  onReset={() => resetPipePrompt("depth")}
                />
                <PipelineSpriteSlot
                  label="Depth map"
                  hint="Must share the rail sprite's dimensions. Powers the light response across the frame."
                  file={depthFile}
                  onPick={(f) => pickSprite("depth", f)}
                  onClear={() => clearSprite("depth")}
                />
              </li>

              <li className="space-y-3">
                <div className="flex items-center gap-3">
                  <PipelineStepBadge n={4} />
                  <h4 className="font-sans-ui text-sm font-semibold text-[var(--ink)]">
                    Get the names &amp; details — fills the form below
                  </h4>
                </div>
                <p className="max-w-2xl font-sans-ui text-xs text-[var(--ink-soft)]">
                  Run the metadata prompt in Nano Banana with the same raw photo.
                  It returns a single JSON object with the English and Urdu
                  names, family, finish, and suggested sizes.
                </p>
                <PipelinePromptBox
                  id="pipe-metadata-prompt"
                  label="Names &amp; details prompt"
                  value={pipePrompts.metadata}
                  onChange={(v) => setPipePrompt("metadata", v)}
                  copied={copied === "PIPE_METADATA"}
                  onCopy={() => handleCopy("PIPE_METADATA", pipePrompts.metadata)}
                  onReset={() => resetPipePrompt("metadata")}
                />
                <div className="space-y-2">
                  <label
                    htmlFor="pipe-meta-paste"
                    className="block font-sans-ui text-xs font-medium text-[var(--ink)]"
                  >
                    Paste Nano Banana&apos;s JSON here
                  </label>
                  <textarea
                    id="pipe-meta-paste"
                    rows={5}
                    value={metaText}
                    onChange={(e) => setMetaText(e.target.value)}
                    placeholder={'{\n  "name": "Woven Gold Tile",\n  ...\n}'}
                    className="w-full resize-y border border-[var(--ink)]/20 bg-white px-3 py-2 font-sans-ui text-xs leading-relaxed focus:border-[var(--ink)] focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={applyMetadataFromText}
                      className="inline-flex min-h-11 items-center bg-[var(--accent)] px-4 font-sans-ui text-xs font-medium text-[var(--paper)] hover:bg-[var(--accent-soft)]"
                    >
                      Fill form from JSON
                    </button>
                    {metaResult && (
                      <p
                        role={metaResult.ok ? "status" : "alert"}
                        className={
                          metaResult.ok
                            ? "font-sans-ui text-xs text-[#1d4e31]"
                            : "font-sans-ui text-xs text-[var(--accent)]"
                        }
                      >
                        {metaResult.message}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            </ol>
          </section>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className={labelClass}>
                <span className={labelTextClass}>Moulding name</span>
                <input
                  required
                  value={newMoulding.name}
                  onChange={(e) =>
                    setNewMoulding({ ...newMoulding, name: e.target.value })
                  }
                  placeholder="Antique Bronze Scroll"
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                <span className={labelTextClass}>Urdu name</span>
                <input
                  dir="rtl"
                  lang="ur"
                  value={newMoulding.nameUrdu}
                  onChange={(e) =>
                    setNewMoulding({ ...newMoulding, nameUrdu: e.target.value })
                  }
                  placeholder="نقشِ کہن"
                  className={`${fieldClass} font-urdu`}
                />
              </label>
              <label className={labelClass}>
                <span className={labelTextClass}>Finish / colour name</span>
                <input
                  required
                  value={newMoulding.finishTag}
                  onChange={(e) =>
                    setNewMoulding({ ...newMoulding, finishTag: e.target.value })
                  }
                  placeholder="Antique Bronze"
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                <span className={labelTextClass}>SKU (internal)</span>
                <input
                  value={newMoulding.sku}
                  onChange={(e) =>
                    setNewMoulding({ ...newMoulding, sku: e.target.value })
                  }
                  placeholder="Optional"
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                <span className={labelTextClass}>Existing family</span>
                <select
                  value={newMoulding.familyId}
                  onChange={(e) =>
                    setNewMoulding({ ...newMoulding, familyId: e.target.value })
                  }
                  className={fieldClass}
                >
                  <option value="">Create a new family…</option>
                  {data.families.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
              {!newMoulding.familyId && (
                <>
                  <label className={labelClass}>
                    <span className={labelTextClass}>New family name</span>
                    <input
                      value={newMoulding.newFamilyName}
                      onChange={(e) =>
                        setNewMoulding({
                          ...newMoulding,
                          newFamilyName: e.target.value,
                        })
                      }
                      placeholder="Baroque Scroll"
                      className={fieldClass}
                    />
                  </label>
                  <label className={labelClass}>
                    <span className={labelTextClass}>Urdu family name</span>
                    <input
                      dir="rtl"
                      lang="ur"
                      value={newMoulding.newFamilyUrdu}
                      onChange={(e) =>
                        setNewMoulding({
                          ...newMoulding,
                          newFamilyUrdu: e.target.value,
                        })
                      }
                      placeholder="نقشِ کہن"
                      className={`${fieldClass} font-urdu`}
                    />
                  </label>
                </>
              )}
              <label className={labelClass}>
                <span className={labelTextClass}>Render mode</span>
                <select
                  value={newMoulding.renderMode}
                  onChange={(e) =>
                    setNewMoulding({
                      ...newMoulding,
                      renderMode: e.target.value as "MITER_RAIL" | "CORNER_CAP",
                    })
                  }
                  className={fieldClass}
                >
                  <option value="MITER_RAIL">Mitred rail (standard)</option>
                  <option value="CORNER_CAP">Corner cap</option>
                </select>
              </label>
              <label className={labelClass}>
                <span className={labelTextClass}>Face width (mm)</span>
                <input
                  type="number"
                  min={5}
                  max={300}
                  required
                  value={newMoulding.faceWidthMm}
                  onChange={(e) =>
                    setNewMoulding({
                      ...newMoulding,
                      faceWidthMm: e.target.value,
                    })
                  }
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                <span className={labelTextClass}>Rabbet depth (mm)</span>
                <input
                  type="number"
                  min={1}
                  max={200}
                  required
                  value={newMoulding.rabbetDepthMm}
                  onChange={(e) =>
                    setNewMoulding({
                      ...newMoulding,
                      rabbetDepthMm: e.target.value,
                    })
                  }
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                <span className={labelTextClass}>Accent colour (hex)</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Accent colour picker"
                    value={
                      HEX_RE.test(newMoulding.accentHex)
                        ? newMoulding.accentHex
                        : "#7b5a34"
                    }
                    onChange={(e) =>
                      setNewMoulding({
                        ...newMoulding,
                        accentHex: e.target.value,
                      })
                    }
                    className="h-11 w-12 border border-[var(--ink)]/20 bg-white p-1"
                  />
                  <input
                    value={newMoulding.accentHex}
                    onChange={(e) =>
                      setNewMoulding({
                        ...newMoulding,
                        accentHex: e.target.value,
                      })
                    }
                    className={fieldClass}
                  />
                </div>
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                <span className={labelTextClass}>Subtitle / description</span>
                <input
                  value={newMoulding.subtitle}
                  onChange={(e) =>
                    setNewMoulding({
                      ...newMoulding,
                      subtitle: e.target.value,
                    })
                  }
                  placeholder="Hand-rubbed bronze with raised baroque relief…"
                  className={fieldClass}
                />
              </label>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={createBusy}
                className="min-h-11 px-5 bg-[var(--ink)] text-[var(--paper)] font-sans-ui text-sm font-medium hover:opacity-90 disabled:opacity-50"
              >
                {createBusy
                  ? "Creating…"
                  : railFile || depthFile
                  ? "Create moulding & upload sprites"
                  : "Create moulding"}
              </button>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="min-h-11 px-4 border border-[var(--ink)]/20 font-sans-ui text-sm hover:bg-[var(--stone)]"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {pageError && (
        <div
          role="alert"
          className="bg-white border border-[var(--accent)]/25 p-6 font-sans-ui text-sm space-y-3"
        >
          <p className="text-[var(--accent)] font-medium">{pageError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setPageError(null);
              void loadFrames();
            }}
            className="min-h-11 px-4 bg-[var(--ink)] text-[var(--paper)]"
          >
            Try again
          </button>
        </div>
      )}

      {loading && !data && (
        <p className="font-sans-ui text-sm text-[var(--ink-soft)]">
          Loading frame library…
        </p>
      )}

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Library sidebar */}
          <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-[var(--ink)]/10 lg:sticky lg:top-20">
            <div className="p-3.5 border-b border-[var(--ink)]/10 space-y-2.5">
              <label htmlFor="frame-search" className="sr-only">
                Search mouldings
              </label>
              <input
                id="frame-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, finish or SKU…"
                className="w-full min-h-11 border border-[var(--ink)]/20 px-3 py-2 font-sans-ui text-sm bg-white focus:outline-none focus:border-[var(--ink)]"
              />
              <p className="font-sans-ui text-[11px] text-[var(--ink-soft)]">
                {data.mouldings.length} mouldings across {data.families.length}{" "}
                families · {data.sizes.length} sizes
              </p>
            </div>
            <div className="max-h-[70vh] overflow-y-auto divide-y divide-[var(--ink)]/10">
              {familiesWithMouldings.length === 0 && (
                <p className="p-4 font-sans-ui text-xs text-[var(--ink-soft)]">
                  No mouldings match “{search}”.
                </p>
              )}
              {familiesWithMouldings.map(({ family, mouldings }) => (
                <div key={family.id} className="p-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
                    <div className="min-w-0">
                      <p className="font-sans-ui text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)] truncate">
                        {family.name}
                      </p>
                      {family.urduName && (
                        <p
                          dir="rtl"
                          lang="ur"
                          className="font-urdu text-sm text-[var(--accent)] leading-tight truncate"
                        >
                          {family.urduName}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingFamilyId === family.id) {
                          setEditingFamilyId(null);
                        } else {
                          setEditingFamilyId(family.id);
                          setFamilyDraft({
                            name: family.name,
                            urduName: family.urduName ?? "",
                          });
                        }
                      }}
                      className="inline-flex items-center min-h-11 px-2 font-sans-ui text-[11px] text-[var(--ink-soft)] underline hover:text-[var(--ink)]"
                    >
                      {editingFamilyId === family.id ? "Close" : "Edit family"}
                    </button>
                  </div>
                  {editingFamilyId === family.id && (
                    <div className="mx-1 mb-2 p-3 bg-[var(--paper)] border border-[var(--ink)]/10 space-y-2">
                      <label className="block font-sans-ui text-[11px] space-y-1">
                        <span>Family name</span>
                        <input
                          value={familyDraft.name}
                          onChange={(e) =>
                            setFamilyDraft({
                              ...familyDraft,
                              name: e.target.value,
                            })
                          }
                          className="w-full min-h-11 border border-[var(--ink)]/20 px-2.5 py-1.5 bg-white text-xs"
                        />
                      </label>
                      <label className="block font-sans-ui text-[11px] space-y-1">
                        <span>Urdu name</span>
                        <input
                          dir="rtl"
                          lang="ur"
                          value={familyDraft.urduName}
                          onChange={(e) =>
                            setFamilyDraft({
                              ...familyDraft,
                              urduName: e.target.value,
                            })
                          }
                          className="w-full min-h-11 border border-[var(--ink)]/20 px-2.5 py-1.5 bg-white text-xs font-urdu"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={familyBusy}
                        onClick={() => handleSaveFamily(family.id)}
                        className="w-full min-h-11 bg-[var(--ink)] text-[var(--paper)] font-sans-ui text-xs font-medium disabled:opacity-50"
                      >
                        {familyBusy ? "Saving…" : "Save family"}
                      </button>
                    </div>
                  )}
                  {mouldings.map((m) => {
                    const active = m.id === selectedId;
                    const published = Boolean(m.railUrl) && m.isActive;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSelect(m)}
                        aria-pressed={active}
                        className={`w-full text-left flex items-center gap-3 p-2 border transition-colors ${
                          active
                            ? "border-[var(--ink)] bg-[var(--paper)]"
                            : "border-transparent hover:bg-[var(--stone)]/50"
                        }`}
                      >
                        <span className="relative w-12 h-12 shrink-0 bg-[var(--stone)] border border-[var(--ink)]/10 flex items-center justify-center overflow-hidden">
                          {m.previewSkin && m.railUrl ? (
                            <FrameSwatch
                              skin={m.previewSkin}
                              resolution={140}
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="w-5 h-5 rounded-full border border-black/15"
                              style={{ backgroundColor: m.accentHex }}
                            />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-sans-ui text-sm font-medium">
                            {m.name}
                          </span>
                          <span className="block truncate font-sans-ui text-[11px] text-[var(--ink-soft)]">
                            {m.finishTag}
                            {m.sku ? ` · ${m.sku}` : ""}
                          </span>
                          {m.nameUrdu && (
                            <span
                              dir="rtl"
                              lang="ur"
                              className="block truncate font-urdu text-xs text-[var(--ink-soft)] leading-tight"
                            >
                              {m.nameUrdu}
                            </span>
                          )}
                          <span className="mt-0.5 flex flex-wrap gap-1 font-sans-ui text-[10px]">
                            <span
                              className={`px-1.5 py-0.5 ${
                                published
                                  ? "bg-[#e7efe9] text-[#1d4e31]"
                                  : "bg-[#f4e6e7] text-[var(--accent)]"
                              }`}
                            >
                              {published
                                ? "Live"
                                : m.railUrl
                                ? m.isActive
                                  ? "Live"
                                  : "Inactive"
                                : "Needs rail"}
                            </span>
                            {!m.isInStock && (
                              <span className="px-1.5 py-0.5 bg-[#ece9e0] text-[var(--ink-soft)]">
                                Sold out
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </aside>

          {/* Editor */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-6">
            {!selected || !draft ? (
              <div className="bg-white border border-[var(--ink)]/10 p-10 text-center font-sans-ui text-sm text-[var(--ink-soft)] space-y-3">
                <p>Select a moulding from the library, or create a new one.</p>
                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  className="min-h-11 px-4 bg-[var(--accent)] text-[var(--paper)]"
                >
                  New Moulding
                </button>
              </div>
            ) : (
              <>
                {/* Preview + assets */}
                <section className="bg-white border border-[var(--ink)]/10 p-5 md:p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-2xl font-bold leading-tight">
                        {selected.name}
                      </h2>
                      {selected.nameUrdu && (
                        <p
                          dir="rtl"
                          lang="ur"
                          className="font-urdu text-lg text-[var(--ink-soft)] leading-tight mt-0.5"
                        >
                          {selected.nameUrdu}
                        </p>
                      )}
                      <p className="font-sans-ui text-xs text-[var(--ink-soft)] mt-1">
                        Slug: <code>{selected.slug}</code>
                        {selected.sku ? ` · SKU ${selected.sku}` : ""} ·{" "}
                        {selected.orderItemCount} order item
                        {selected.orderItemCount === 1 ? "" : "s"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 font-sans-ui text-[11px]">
                      <span
                        className={`px-2.5 py-1 border ${
                          selected.isActive
                            ? "border-[#1d4e31]/30 bg-[#e7efe9] text-[#1d4e31]"
                            : "border-[var(--ink)]/15 bg-[var(--stone)] text-[var(--ink-soft)]"
                        }`}
                      >
                        {selected.isActive ? "Active in Studio" : "Inactive"}
                      </span>
                      <span
                        className={`px-2.5 py-1 border ${
                          selected.isInStock
                            ? "border-[#1d4e31]/30 bg-[#e7efe9] text-[#1d4e31]"
                            : "border-[var(--accent)]/25 bg-[var(--accent)]/5 text-[var(--accent)]"
                        }`}
                      >
                        {selected.isInStock ? "In stock" : "Sold out"}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                    <div className="xl:col-span-7 bg-[var(--stone)]/70 border border-[var(--ink)]/10 p-3">
                      <div className="relative w-full h-[280px] md:h-[320px]">
                        {livePreviewSkin && previewSize ? (
                          <FrameCanvas
                            skin={livePreviewSkin}
                            size={previewSize}
                            orientation="portrait"
                            mode="framed"
                            showDepthLight
                            showGlassSheen
                          />
                        ) : (
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-center gap-2 font-sans-ui text-sm text-[var(--ink-soft)] px-6">
                            <span
                              aria-hidden="true"
                              className="w-12 h-12 rounded-full border border-black/15"
                              style={{ backgroundColor: draft.accentHex }}
                            />
                            <p className="font-medium text-[var(--ink)]">
                              Rail sprite required
                            </p>
                            <p className="text-xs max-w-[36ch]">
                              Upload the seamless horizontal rail PNG below to
                              activate the live Studio preview and publish this
                              moulding.
                            </p>
                          </div>
                        )}
                      </div>
                      <p className="font-sans-ui text-[11px] text-[var(--ink-soft)] text-center mt-2">
                        Live preview · {draft.isInStock ? "In stock" : "Sold out"} ·{" "}
                        {draft.filterCss || "none"}
                      </p>
                    </div>

                    <div className="xl:col-span-5 space-y-3">
                      {assetKinds.map(({ kind, title, target, url }) => {
                        const busy = busyAsset === kind;
                        return (
                          <div
                            key={kind}
                            className="border border-[var(--ink)]/10 p-3 flex gap-3 items-center bg-[var(--paper)]/60"
                          >
                            <div className="w-16 h-16 shrink-0 bg-white border border-[var(--ink)]/10 flex items-center justify-center overflow-hidden">
                              {url ? (
                                kind === "depth" ? (
                                  <img
                                    src={url}
                                    alt={`${title} preview`}
                                    className="w-full h-full object-cover"
                                  />
                                ) : kind === "corner" ? (
                                  <img
                                    src={url}
                                    alt={`${title} preview`}
                                    className="w-full h-full object-contain p-1"
                                  />
                                ) : (
                                  <img
                                    src={url}
                                    alt={`${title} preview`}
                                    className="w-full h-full object-cover"
                                  />
                                )
                              ) : (
                                <span className="font-sans-ui text-[10px] text-[var(--ink-soft)] text-center px-1">
                                  No file
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-sans-ui text-sm font-medium">
                                {title}
                                {url && (
                                  <span className="ml-2 text-[10px] font-normal text-[#1d4e31]">
                                    Uploaded
                                  </span>
                                )}
                              </p>
                              <p className="font-sans-ui text-[11px] text-[var(--ink-soft)] leading-snug">
                                {target}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                <label
                                  className={`inline-flex items-center min-h-9 px-3 border font-sans-ui text-xs font-medium cursor-pointer transition-colors ${
                                    busy
                                      ? "opacity-50 pointer-events-none border-[var(--ink)]/15"
                                      : "border-[var(--ink)]/25 bg-white hover:bg-[var(--stone)]"
                                  }`}
                                >
                                  {busy
                                    ? "Uploading…"
                                    : url
                                    ? `Replace ${kind}`
                                    : `Upload ${kind}`}
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/avif"
                                    disabled={busy}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      e.target.value = "";
                                      handleAssetUpload(kind, file);
                                    }}
                                    className="sr-only"
                                  />
                                </label>
                                {url && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleAssetRemove(kind)}
                                    className="inline-flex items-center min-h-9 px-2 font-sans-ui text-xs text-[var(--accent)] hover:underline disabled:opacity-50"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Details & pricing */}
                <section className="bg-white border border-[var(--ink)]/10 p-5 md:p-6 space-y-5">
                  <div>
                    <h2 className="text-xl font-bold">Details, stock &amp; pricing</h2>
                    <p className="font-sans-ui text-xs text-[var(--ink-soft)] mt-1">
                      Prices are in PKR. Leave a size price blank to use the
                      default size price shown underneath.
                    </p>
                  </div>
                  <form onSubmit={handleSaveDetails} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                      <label className={labelClass}>
                        <span className={labelTextClass}>Moulding name</span>
                        <input
                          required
                          value={draft.name}
                          onChange={(e) =>
                            setDraft({ ...draft, name: e.target.value })
                          }
                          className={fieldClass}
                        />
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>Urdu name</span>
                        <input
                          dir="rtl"
                          lang="ur"
                          value={draft.nameUrdu}
                          onChange={(e) =>
                            setDraft({ ...draft, nameUrdu: e.target.value })
                          }
                          placeholder="نقشِ کہن"
                          className={`${fieldClass} font-urdu`}
                        />
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>Finish / colour name</span>
                        <input
                          required
                          value={draft.finishTag}
                          onChange={(e) =>
                            setDraft({ ...draft, finishTag: e.target.value })
                          }
                          className={fieldClass}
                        />
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>SKU (internal)</span>
                        <input
                          value={draft.sku}
                          onChange={(e) =>
                            setDraft({ ...draft, sku: e.target.value })
                          }
                          className={fieldClass}
                        />
                      </label>
                      <label className={`${labelClass} sm:col-span-2 xl:col-span-3`}>
                        <span className={labelTextClass}>Subtitle / description</span>
                        <input
                          value={draft.subtitle}
                          onChange={(e) =>
                            setDraft({ ...draft, subtitle: e.target.value })
                          }
                          className={fieldClass}
                        />
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>Family</span>
                        <select
                          value={draft.familyId}
                          onChange={(e) =>
                            setDraft({ ...draft, familyId: e.target.value })
                          }
                          className={fieldClass}
                        >
                          {data.families.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>Render mode</span>
                        <select
                          value={draft.renderMode}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              renderMode: e.target.value as
                                | "MITER_RAIL"
                                | "CORNER_CAP",
                            })
                          }
                          className={fieldClass}
                        >
                          <option value="MITER_RAIL">Mitred rail (standard)</option>
                          <option value="CORNER_CAP">Corner cap</option>
                        </select>
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>CSS filter tweak</span>
                        <input
                          value={draft.filterCss}
                          onChange={(e) =>
                            setDraft({ ...draft, filterCss: e.target.value })
                          }
                          placeholder="none"
                          className={fieldClass}
                        />
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>Face width (mm)</span>
                        <input
                          type="number"
                          min={5}
                          max={300}
                          value={draft.faceWidthMm}
                          onChange={(e) =>
                            setDraft({ ...draft, faceWidthMm: e.target.value })
                          }
                          className={fieldClass}
                        />
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>Rabbet depth (mm)</span>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={draft.rabbetDepthMm}
                          onChange={(e) =>
                            setDraft({ ...draft, rabbetDepthMm: e.target.value })
                          }
                          className={fieldClass}
                        />
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>Accent colour (hex)</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label="Accent colour picker"
                            value={
                              HEX_RE.test(draft.accentHex)
                                ? draft.accentHex
                                : "#7b5a34"
                            }
                            onChange={(e) =>
                              setDraft({ ...draft, accentHex: e.target.value })
                            }
                            className="h-11 w-12 border border-[var(--ink)]/20 bg-white p-1"
                          />
                          <input
                            value={draft.accentHex}
                            onChange={(e) =>
                              setDraft({ ...draft, accentHex: e.target.value })
                            }
                            className={fieldClass}
                          />
                        </div>
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>Sort order</span>
                        <input
                          type="number"
                          min={0}
                          value={draft.sortOrder}
                          onChange={(e) =>
                            setDraft({ ...draft, sortOrder: e.target.value })
                          }
                          className={fieldClass}
                        />
                      </label>
                      <div className="flex items-end gap-4 pb-1 font-sans-ui text-sm">
                        <label className="inline-flex items-center gap-2 min-h-11 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.isActive}
                            onChange={(e) =>
                              setDraft({ ...draft, isActive: e.target.checked })
                            }
                            className="w-4 h-4 accent-[var(--ink)]"
                          />
                          <span>Active in Studio</span>
                        </label>
                        <label className="inline-flex items-center gap-2 min-h-11 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.isInStock}
                            onChange={(e) =>
                              setDraft({ ...draft, isInStock: e.target.checked })
                            }
                            className="w-4 h-4 accent-[var(--ink)]"
                          />
                          <span>In stock</span>
                        </label>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-sans-ui text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)] mb-2">
                        Size availability &amp; price overrides
                      </h3>
                      <div className="overflow-x-auto border border-[var(--ink)]/10">
                        <table className="w-full text-left font-sans-ui text-xs">
                          <thead className="bg-[var(--stone)]/60 text-[var(--ink-soft)]">
                            <tr>
                              <th className="py-2.5 px-3 font-medium">Size</th>
                              <th className="py-2.5 px-3 font-medium text-center">
                                Offer
                              </th>
                              <th className="py-2.5 px-3 font-medium text-center">
                                In stock
                              </th>
                              <th className="py-2.5 px-3 font-medium">
                                Empty frame price (PKR)
                              </th>
                              <th className="py-2.5 px-3 font-medium">
                                Framed print price (PKR)
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {draft.sizeRules.map((rule) => (
                              <tr
                                key={rule.sizeId}
                                className="border-t border-[var(--ink)]/10"
                              >
                                <td className="py-2.5 px-3 font-medium">
                                  {rule.sizeLabel}{" "}
                                  <span className="text-[var(--ink-soft)]">
                                    ({rule.sizeCode})
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <input
                                    type="checkbox"
                                    aria-label={`Offer ${rule.sizeLabel}`}
                                    checked={rule.isAvailable}
                                    onChange={(e) =>
                                      updateRule(rule.sizeId, {
                                        isAvailable: e.target.checked,
                                      })
                                    }
                                    className="w-4 h-4 accent-[var(--ink)]"
                                  />
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <input
                                    type="checkbox"
                                    aria-label={`${rule.sizeLabel} in stock`}
                                    checked={rule.isInStock}
                                    onChange={(e) =>
                                      updateRule(rule.sizeId, {
                                        isInStock: e.target.checked,
                                      })
                                    }
                                    className="w-4 h-4 accent-[var(--ink)]"
                                  />
                                </td>
                                <td className="py-2 px-3">
                                  <input
                                    inputMode="numeric"
                                    aria-label={`${rule.sizeLabel} empty frame price override`}
                                    value={rule.emptyPrice}
                                    onChange={(e) =>
                                      updateRule(rule.sizeId, {
                                        emptyPrice: e.target.value,
                                      })
                                    }
                                    placeholder={`Default ${rule.baseEmptyPricePkr.toLocaleString()}`}
                                    className="w-full min-h-10 border border-[var(--ink)]/20 px-2.5 py-1.5 bg-white text-xs"
                                  />
                                </td>
                                <td className="py-2 px-3">
                                  <input
                                    inputMode="numeric"
                                    aria-label={`${rule.sizeLabel} framed print price override`}
                                    value={rule.framedPrice}
                                    onChange={(e) =>
                                      updateRule(rule.sizeId, {
                                        framedPrice: e.target.value,
                                      })
                                    }
                                    placeholder={`Default ${rule.baseFramedPricePkr.toLocaleString()}`}
                                    className="w-full min-h-10 border border-[var(--ink)]/20 px-2.5 py-1.5 bg-white text-xs"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="submit"
                        disabled={saving}
                        className="min-h-11 px-5 bg-[var(--ink)] text-[var(--paper)] font-sans-ui text-sm font-medium hover:opacity-90 disabled:opacity-50"
                      >
                        {saving ? "Saving…" : "Save details & pricing"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          applyMoulding(selected);
                          flash("ok", "Changes discarded.");
                        }}
                        className="min-h-11 px-4 border border-[var(--ink)]/20 font-sans-ui text-sm hover:bg-[var(--stone)]"
                      >
                        Discard changes
                      </button>
                      <button
                        type="button"
                        disabled={deleting || selected.orderItemCount > 0}
                        title={
                          selected.orderItemCount > 0
                            ? "Used by existing orders — set it inactive instead."
                            : undefined
                        }
                        onClick={handleDelete}
                        className="min-h-11 px-4 border border-[var(--accent)]/35 text-[var(--accent)] font-sans-ui text-sm hover:bg-[var(--accent)]/5 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {deleting ? "Deleting…" : "Delete moulding"}
                      </button>
                      {selected.orderItemCount > 0 && (
                        <span className="font-sans-ui text-[11px] text-[var(--ink-soft)]">
                          In existing orders — deactivate instead of deleting.
                        </span>
                      )}
                    </div>
                  </form>
                </section>

                {/* Prompts */}
                <section className="bg-white border border-[var(--ink)]/10 p-5 md:p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold">AI image prompt library</h2>
                      <p className="font-sans-ui text-xs text-[var(--ink-soft)] mt-1 max-w-xl">
                        Per-moulding corner and negative prompts. Rail and depth
                        sprites use the universal Nano Banana prompts from the
                        New moulding panel, so they are not duplicated here.
                        Target folder: <code>frames/{selected.slug}/</code>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyAiKit}
                      className="min-h-11 px-4 border border-[var(--ink)]/25 font-sans-ui text-sm font-medium bg-[var(--paper)] hover:bg-[var(--stone)]"
                    >
                      {copied === "AI_KIT" ? "AI kit copied ✓" : "Copy AI kit"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {LIBRARY_PROMPT_KINDS.map((kind) => {
                      const meta = PROMPT_META[kind];
                      const inputId = `prompt-${selected.id}-${kind}`;
                      const isCopied = copied === kind;
                      return (
                        <div
                          key={kind}
                          className="border border-[var(--ink)]/10 bg-[var(--paper)]/50 p-4 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <label
                              htmlFor={inputId}
                              className="font-sans-ui text-sm font-semibold"
                            >
                              {meta.label}
                              {meta.filename && (
                                <span className="ml-2 font-mono text-[11px] font-normal text-[var(--ink-soft)]">
                                  {meta.filename}
                                </span>
                              )}
                            </label>
                            <button
                              type="button"
                              onClick={() => handleCopy(kind, prompts[kind] ?? "")}
                              className="shrink-0 min-h-9 px-3 border border-[var(--ink)]/25 bg-white font-sans-ui text-xs font-medium hover:bg-[var(--stone)]"
                            >
                              {isCopied ? "Copied ✓" : "Copy"}
                            </button>
                          </div>
                          <p className="font-sans-ui text-[11px] text-[var(--ink-soft)] leading-snug">
                            {meta.hint}
                          </p>
                          <p className="font-sans-ui text-[10px] uppercase tracking-[0.1em] text-[var(--ink-soft)]">
                            {meta.target}
                          </p>
                          <textarea
                            id={inputId}
                            value={prompts[kind] ?? ""}
                            onChange={(e) =>
                              setPrompts({ ...prompts, [kind]: e.target.value })
                            }
                            rows={kind === "NEGATIVE" ? 4 : 6}
                            className="w-full border border-[var(--ink)]/20 p-3 font-sans-ui text-xs leading-relaxed bg-white focus:outline-none focus:border-[var(--ink)] resize-y"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={savingPrompts}
                      onClick={handleSavePrompts}
                      className="min-h-11 px-5 bg-[var(--ink)] text-[var(--paper)] font-sans-ui text-sm font-medium hover:opacity-90 disabled:opacity-50"
                    >
                      {savingPrompts ? "Saving prompts…" : "Save prompt library"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrompts(toPrompts(selected))}
                      className="min-h-11 px-4 border border-[var(--ink)]/20 font-sans-ui text-sm hover:bg-[var(--stone)]"
                    >
                      Reset prompt edits
                    </button>
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
