"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  NANO_BANANA_URL,
  UNIVERSAL_PIPELINE_PROMPTS,
  buildMetadataPrompt,
  parseMouldingMetadata,
  type MouldingMetadata,
} from "@/lib/prompt-templates";
import {
  extractDominantHex,
  processRailWhiteBackground,
} from "@/lib/image-client";
import type { AdminFamily, AdminMoulding } from "@/lib/admin-client-types";

export interface SpriteAssetState {
  originalFile: File;
  file: File;
  url: string;
  removedBg?: boolean;
  trimmedRows?: number;
}

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundImage:
    "linear-gradient(45deg, #e5e5e5 25%, transparent 25%), linear-gradient(-45deg, #e5e5e5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e5e5 75%), linear-gradient(-45deg, transparent 75%, #e5e5e5 75%)",
  backgroundSize: "12px 12px",
  backgroundPosition: "0 0, 0 6px, 6px -6px, -6px 0",
  backgroundColor: "#ffffff",
};

function StepBadge({ n }: { n: number }) {
  return (
    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-[var(--paper)] font-sans-ui text-[11px] font-semibold">
      {n}
    </span>
  );
}

function DropZone({
  accept,
  label,
  hasFile,
  onPick,
  compact = false,
}: {
  accept: string;
  label: string;
  hasFile: boolean;
  onPick: (file: File | undefined) => void;
  compact?: boolean;
}) {
  const [dragging, setDragging] = useState(false);

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onPick(file);
      }}
      className={`inline-flex cursor-pointer items-center justify-center border border-dashed text-center font-sans-ui text-xs transition-colors ${
        compact ? "min-h-10 px-3 py-1.5" : "min-h-11 px-3.5 py-2"
      } ${
        dragging
          ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
          : hasFile
          ? "border-[var(--ink)]/25 bg-white text-[var(--ink)] hover:bg-[var(--stone)]"
          : "border-[var(--ink)]/30 bg-white text-[var(--ink-soft)] hover:border-[var(--ink)] hover:text-[var(--ink)]"
      }`}
    >
      <span>{label}</span>
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          onPick(file);
        }}
      />
    </label>
  );
}

function CompactPromptCard({
  step,
  title,
  subtitle,
  promptValue,
  onPromptChange,
  copied,
  onCopy,
  rightControl,
  children,
}: {
  step: number;
  title: string;
  subtitle?: string;
  promptValue: string;
  onPromptChange: (val: string) => void;
  copied: boolean;
  onCopy: () => void;
  rightControl?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border border-[var(--ink)]/15 bg-white p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center gap-2.5 justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <StepBadge n={step} />
          <div className="min-w-0">
            <h4 className="font-sans-ui text-sm font-semibold text-[var(--ink)] leading-tight">
              {title}
            </h4>
            {subtitle && (
              <p className="font-sans-ui text-[11px] text-[var(--ink-soft)]">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex min-h-9 items-center border border-[var(--ink)]/20 bg-[var(--paper)] px-3 font-sans-ui text-xs font-medium hover:bg-[var(--stone)]"
          >
            {copied ? "Copied ✓" : "Copy prompt"}
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="inline-flex min-h-9 items-center px-2 font-sans-ui text-[11px] text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            {open ? "Hide prompt ▴" : "View / edit prompt ▾"}
          </button>
          {rightControl}
        </div>
      </div>

      {open && (
        <textarea
          rows={5}
          value={promptValue}
          onChange={(e) => onPromptChange(e.target.value)}
          className="w-full resize-y border border-[var(--ink)]/20 bg-[var(--paper)] px-3 py-2 font-sans-ui text-xs leading-relaxed focus:border-[var(--ink)] focus:outline-none"
        />
      )}

      {children}
    </div>
  );
}

export interface NanoBananaPipelineProps {
  mode?: "create" | "edit";
  families: AdminFamily[];
  mouldings: AdminMoulding[];
  editingId?: string;
  lockedFamily?: AdminFamily | null;
  railAsset: SpriteAssetState | null;
  depthAsset: SpriteAssetState | null;
  onRailChange: (asset: SpriteAssetState | null) => void;
  onDepthChange: (asset: SpriteAssetState | null) => void;
  onExtractAccentHex?: (hex: string) => void;
  onApplyMetadata?: (
    md: MouldingMetadata,
    meta: { ignored: string[]; matchedFamily: AdminFamily | null }
  ) => void;
  keepOriginalBg: boolean;
  onKeepOriginalBgChange: (keep: boolean) => void;
}

export default function NanoBananaPipeline({
  mode = "create",
  families,
  mouldings,
  editingId,
  lockedFamily = null,
  railAsset,
  depthAsset,
  onRailChange,
  onDepthChange,
  onExtractAccentHex,
  onApplyMetadata,
  keepOriginalBg,
  onKeepOriginalBgChange,
}: NanoBananaPipelineProps) {
  const [refPhoto, setRefPhoto] = useState<{ url: string; name: string } | null>(
    null
  );
  const [railPrompt, setRailPrompt] = useState(UNIVERSAL_PIPELINE_PROMPTS.rail);
  const [depthPrompt, setDepthPrompt] = useState(
    UNIVERSAL_PIPELINE_PROMPTS.depth
  );
  const [metaPrompt, setMetaPrompt] = useState(() =>
    buildMetadataPrompt(families, lockedFamily, mouldings, editingId)
  );
  const [copied, setCopied] = useState<string | null>(null);
  const [processingRail, setProcessingRail] = useState(false);

  const hasJsonAccent = useRef(false);
  const [metaText, setMetaText] = useState("");
  const [metaResult, setMetaResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [showMetaInEdit, setShowMetaInEdit] = useState(false);

  useEffect(() => {
    setMetaPrompt(buildMetadataPrompt(families, lockedFamily, mouldings, editingId));
  }, [families, lockedFamily, mouldings, editingId]);

  useEffect(() => {
    return () => {
      if (refPhoto) URL.revokeObjectURL(refPhoto.url);
    };
  }, [refPhoto]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => {
        setCopied((curr) => (curr === key ? null : curr));
      }, 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const applyRailFile = async (rawFile: File, keepBg: boolean) => {
    setProcessingRail(true);
    try {
      let processedFile = rawFile;
      let removedBg = false;
      let trimmedRows = 0;

      if (!keepBg) {
        const result = await processRailWhiteBackground(rawFile);
        processedFile = result.file;
        removedBg = result.removedBackground;
        trimmedRows = result.trimmedRows;
      }

      if (railAsset?.url) URL.revokeObjectURL(railAsset.url);
      const url = URL.createObjectURL(processedFile);
      onRailChange({
        originalFile: rawFile,
        file: processedFile,
        url,
        removedBg,
        trimmedRows,
      });

      if (onExtractAccentHex) {
        const hex = await extractDominantHex(processedFile);
        if (hex && !hasJsonAccent.current) onExtractAccentHex(hex);
      }
    } finally {
      setProcessingRail(false);
    }
  };

  const handleToggleKeepBg = async (nextKeep: boolean) => {
    onKeepOriginalBgChange(nextKeep);
    if (railAsset) {
      await applyRailFile(railAsset.originalFile, nextKeep);
    }
  };

  const handlePickDepth = (file: File | undefined) => {
    if (!file) return;
    if (depthAsset?.url) URL.revokeObjectURL(depthAsset.url);
    const url = URL.createObjectURL(file);
    onDepthChange({ originalFile: file, file, url });
  };

  const handleClearDepth = () => {
    if (depthAsset?.url) URL.revokeObjectURL(depthAsset.url);
    onDepthChange(null);
  };

  const handleClearRail = () => {
    if (railAsset?.url) URL.revokeObjectURL(railAsset.url);
    onRailChange(null);
  };

  const handlePickRef = (file: File | undefined) => {
    if (!file) return;
    if (refPhoto?.url) URL.revokeObjectURL(refPhoto.url);
    setRefPhoto({ url: URL.createObjectURL(file), name: file.name });
  };

  const parseAndApply = (raw: string) => {
    if (!raw.trim()) {
      setMetaResult(null);
      return;
    }
    const result = parseMouldingMetadata(raw);
    if (!result.ok) {
      setMetaResult({ ok: false, message: result.error });
      return;
    }
    const md = result.value;
    const famLower = md.familyName.toLowerCase().trim();
    const matchedFamily = famLower
      ? families.find((f) => f.name.trim().toLowerCase() === famLower) ?? null
      : null;

    if (md.accentHex) hasJsonAccent.current = true;
    onApplyMetadata?.(md, { ignored: result.ignored, matchedFamily });

    const parts: string[] = [];
    if (md.name) parts.push("name");
    if (md.finishTag) parts.push("finish");
    if (md.nameUrdu) parts.push("Urdu");
    if (md.secondaryAccentHex) parts.push("second colour");
    if (md.accentHex) parts.push("accent colour");
    if (md.sku) parts.push("SKU");
    if (md.faceWidthMm) parts.push("face width");
    if (md.profileDepthMm) parts.push("profile depth");
    if (md.subtitle) parts.push("subtitle");

    const famNote = lockedFamily
      ? `Kept locked family: ${lockedFamily.name}`
      : matchedFamily
      ? `Matched existing family: ${matchedFamily.name}`
      : md.familyName
      ? `Will create new family: ${md.familyName}`
      : "";
    setMetaResult({
      ok: true,
      message: `Parsed ${parts.join(", ") || "fields"}${
        famNote ? ` · ${famNote}` : ""
      }.`,
    });
  };

  const isEdit = mode === "edit";

  return (
    <section
      aria-label="Nano Banana workflow"
      className="border border-[var(--ink)]/15 bg-[var(--paper)] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-sans-ui text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
            {isEdit
              ? "Regenerate sprites with Nano Banana"
              : "Clean & name with Nano Banana"}
          </h3>
          <p className="font-sans-ui text-[11px] text-[var(--ink-soft)] mt-0.5">
            {isEdit
              ? "Replace the rail or depth map. White outer margins are stripped automatically."
              : "Copy a prompt, run it in Gemini, then drop the result back here."}
          </p>
        </div>
        <a
          href={NANO_BANANA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 items-center gap-1 bg-[var(--ink)] px-3 font-sans-ui text-xs font-medium text-[var(--paper)] hover:opacity-90"
        >
          Open Nano Banana <span aria-hidden="true">↗</span>
        </a>
      </div>

      {/* Step 1: Reference photo (create mode only) */}
      {!isEdit && (
        <div className="border border-[var(--ink)]/15 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <StepBadge n={1} />
            <div className="min-w-0">
              <h4 className="font-sans-ui text-sm font-semibold text-[var(--ink)] leading-tight">
                Raw workshop reference photo
              </h4>
              <p className="font-sans-ui text-[11px] text-[var(--ink-soft)]">
                Optional local reference while working in Gemini.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            {refPhoto && (
              <>
                <img
                  src={refPhoto.url}
                  alt="Reference photo"
                  className="h-10 w-12 border border-[var(--ink)]/15 bg-white object-contain"
                />
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(refPhoto.url);
                    setRefPhoto(null);
                  }}
                  className="font-sans-ui text-[11px] text-[var(--ink-soft)] underline hover:text-[var(--accent)]"
                >
                  Clear
                </button>
              </>
            )}
            <DropZone
              compact
              accept="image/*"
              hasFile={Boolean(refPhoto)}
              label={refPhoto ? "Replace photo" : "Drop or choose photo"}
              onPick={handlePickRef}
            />
          </div>
        </div>
      )}

      {/* Step 2: Straight Rail Sprite */}
      <CompactPromptCard
        step={isEdit ? 1 : 2}
        title="Straight rail sprite"
        subtitle="White margins auto-removed & trimmed to fill 100% height"
        promptValue={railPrompt}
        onPromptChange={setRailPrompt}
        copied={copied === "RAIL"}
        onCopy={() => handleCopy("RAIL", railPrompt)}
        rightControl={
          <DropZone
            compact
            accept="image/png,image/jpeg,image/webp"
            hasFile={Boolean(railAsset)}
            label={
              processingRail
                ? "Cleaning…"
                : railAsset
                ? "Replace rail"
                : "Drop rail image"
            }
            onPick={(f) => {
              if (f) void applyRailFile(f, keepOriginalBg);
            }}
          />
        }
      >
        {railAsset && (
          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[var(--ink)]/10">
            <div
              className="h-12 w-36 border border-[var(--ink)]/15 overflow-hidden flex items-center justify-center shrink-0"
              style={CHECKERBOARD_STYLE}
              title="Checkerboard preview confirms transparent background"
            >
              <img
                src={railAsset.url}
                alt="Rail sprite transparency preview"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate font-sans-ui text-xs font-medium text-[var(--ink)]">
                {railAsset.file.name}
              </p>
              <p className="font-sans-ui text-[11px] text-[var(--ink-soft)]">
                {keepOriginalBg
                  ? "Original background kept"
                  : railAsset.removedBg || (railAsset.trimmedRows ?? 0) > 0
                  ? `Cleaned white margins${
                      railAsset.trimmedRows
                        ? ` · trimmed ${railAsset.trimmedRows}px`
                        : ""
                    }`
                  : "Already clean (no white outer margin found)"}
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 font-sans-ui text-[11px] text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={keepOriginalBg}
                onChange={(e) => void handleToggleKeepBg(e.target.checked)}
                className="w-3.5 h-3.5 accent-[var(--ink)]"
              />
              <span>Keep original background</span>
            </label>
            <button
              type="button"
              onClick={handleClearRail}
              className="font-sans-ui text-[11px] text-[var(--accent)] hover:underline"
            >
              Remove
            </button>
          </div>
        )}
      </CompactPromptCard>

      {/* Step 3: Grayscale Depth Map */}
      <CompactPromptCard
        step={isEdit ? 2 : 3}
        title="Grayscale depth map (optional)"
        subtitle="Powers light relief across the frame"
        promptValue={depthPrompt}
        onPromptChange={setDepthPrompt}
        copied={copied === "DEPTH"}
        onCopy={() => handleCopy("DEPTH", depthPrompt)}
        rightControl={
          <DropZone
            compact
            accept="image/png,image/jpeg,image/webp"
            hasFile={Boolean(depthAsset)}
            label={depthAsset ? "Replace depth" : "Drop depth map"}
            onPick={handlePickDepth}
          />
        }
      >
        {depthAsset && (
          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[var(--ink)]/10">
            <img
              src={depthAsset.url}
              alt="Depth map preview"
              className="h-12 w-36 border border-[var(--ink)]/15 bg-white object-contain shrink-0"
            />
            <span className="min-w-0 flex-1 truncate font-sans-ui text-xs text-[var(--ink)]">
              {depthAsset.file.name}
            </span>
            <button
              type="button"
              onClick={handleClearDepth}
              className="font-sans-ui text-[11px] text-[var(--accent)] hover:underline"
            >
              Remove
            </button>
          </div>
        )}
      </CompactPromptCard>

      {/* Step 4: JSON Metadata (expanded in create mode, collapsed/optional in edit mode) */}
      {isEdit && !showMetaInEdit ? (
        <button
          type="button"
          onClick={() => setShowMetaInEdit(true)}
          className="w-full border border-dashed border-[var(--ink)]/20 bg-white/70 px-3.5 py-2.5 text-left font-sans-ui text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] hover:border-[var(--ink)]/40"
        >
          + Optional: also regenerate names &amp; metadata JSON ▾
        </button>
      ) : (
        <CompactPromptCard
          step={isEdit ? 3 : 4}
          title="Names & details JSON"
          subtitle={
            lockedFamily
              ? `Family locked to "${lockedFamily.name}" — AI returns 9 finish fields including accent colours`
              : "Creating new family — AI suggests name, Urdu, family & dimensions"
          }
          promptValue={metaPrompt}
          onPromptChange={setMetaPrompt}
          copied={copied === "META"}
          onCopy={() => handleCopy("META", metaPrompt)}
        >
          <div className="space-y-2 pt-1 border-t border-[var(--ink)]/10">
            <textarea
              rows={4}
              value={metaText}
              onChange={(e) => {
                const next = e.target.value;
                setMetaText(next);
                parseAndApply(next);
              }}
              placeholder={'Paste JSON from Gemini here — auto-applies immediately…'}
              className="w-full resize-y border border-[var(--ink)]/20 bg-[var(--paper)] px-3 py-2 font-sans-ui text-xs leading-relaxed focus:border-[var(--ink)] focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              {metaResult ? (
                <p
                  role={metaResult.ok ? "status" : "alert"}
                  className={`font-sans-ui text-xs ${
                    metaResult.ok ? "text-[#1d4e31]" : "text-[var(--accent)]"
                  }`}
                >
                  {metaResult.ok ? "✓ " : "⚠ "}
                  {metaResult.message}
                </p>
              ) : (
                <span className="font-sans-ui text-[11px] text-[var(--ink-soft)]">
                  Auto-parses on paste. Existing families are injected into the prompt above.
                </span>
              )}
              <button
                type="button"
                onClick={() => parseAndApply(metaText)}
                className="inline-flex min-h-8 items-center border border-[var(--ink)]/20 bg-white px-2.5 font-sans-ui text-[11px] font-medium hover:bg-[var(--stone)]"
              >
                Re-apply JSON
              </button>
            </div>
          </div>
        </CompactPromptCard>
      )}
    </section>
  );
}
