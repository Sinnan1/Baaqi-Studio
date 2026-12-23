"use client";

import React from "react";
import FrameSwatch from "@/components/FrameSwatch";
import type { AdminFamily, AdminMoulding } from "@/lib/admin-client-types";

const fieldClass =
  "w-full min-h-11 border border-[var(--ink)]/20 px-3 py-2 font-sans-ui text-sm bg-white focus:outline-none focus:border-[var(--ink)]";
const labelClass = "block font-sans-ui text-xs space-y-1.5";
const labelTextClass = "font-medium text-[var(--ink)]";

export interface FamilySelectorProps {
  families: AdminFamily[];
  mouldings: AdminMoulding[];
  selectedFamilyId: string;
  onSelectFamily: (familyId: string) => void;
  allowCreate?: boolean;
  newFamilyName?: string;
  newFamilyUrdu?: string;
  onNewFamilyNameChange?: (value: string) => void;
  onNewFamilyUrduChange?: (value: string) => void;
  matchedBadge?: { tone: "existing" | "new"; text: string } | null;
}

export default function FamilySelector({
  families,
  mouldings,
  selectedFamilyId,
  onSelectFamily,
  allowCreate = true,
  newFamilyName = "",
  newFamilyUrdu = "",
  onNewFamilyNameChange,
  onNewFamilyUrduChange,
  matchedBadge,
}: FamilySelectorProps) {
  const isCreatingNew = allowCreate && !selectedFamilyId;
  const selectedFamily = selectedFamilyId
    ? families.find((f) => f.id === selectedFamilyId) ?? null
    : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-sans-ui text-xs font-semibold text-[var(--ink)]">
          Carving Family
        </span>
        {matchedBadge && (
          <span
            className={`inline-flex items-center px-2 py-0.5 font-sans-ui text-[11px] font-medium border ${
              matchedBadge.tone === "existing"
                ? "border-[#1d4e31]/30 bg-[#e7efe9] text-[#1d4e31]"
                : "border-[#9a6b16]/30 bg-[#fbf4e4] text-[#7c530e]"
            }`}
          >
            {matchedBadge.text}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {families.map((family) => {
          const siblings = mouldings.filter((m) => m.familyId === family.id);
          const previewSibling =
            siblings.find((m) => m.previewSkin && m.railUrl) ?? siblings[0] ?? null;
          const active = selectedFamilyId === family.id;

          return (
            <button
              key={family.id}
              type="button"
              onClick={() => onSelectFamily(family.id)}
              aria-pressed={active}
              className={`group flex items-center gap-2.5 p-2.5 text-left border transition-colors ${
                active
                  ? "border-[var(--ink)] bg-[var(--paper)] ring-1 ring-[var(--ink)]"
                  : "border-[var(--ink)]/15 bg-white hover:border-[var(--ink)]/40 hover:bg-[var(--stone)]/40"
              }`}
            >
              <span className="relative h-8 w-8 shrink-0 overflow-hidden border border-[var(--ink)]/10 bg-[var(--stone)] flex items-center justify-center">
                {previewSibling?.previewSkin && previewSibling.railUrl ? (
                  <FrameSwatch skin={previewSibling.previewSkin} resolution={96} />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 rounded-full border border-black/15"
                    style={{
                      backgroundColor: previewSibling?.accentHex ?? "#7b5a34",
                    }}
                  />
                )}
              </span>

              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="flex items-baseline gap-1.5 min-w-0">
                  <span className="truncate font-sans-ui text-xs font-semibold text-[var(--ink)]">
                    {family.name}
                  </span>
                  {family.urduName && (
                    <span
                      dir="rtl"
                      lang="ur"
                      className="shrink-0 font-urdu text-xs text-[var(--accent)] leading-none"
                    >
                      {family.urduName}
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-1 flex-wrap">
                  {siblings.slice(0, 7).map((s) => (
                    <span
                      key={s.id}
                      title={`${s.finishTag} (${s.accentHex})`}
                      className="h-2.5 w-2.5 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: s.accentHex }}
                    />
                  ))}
                  {siblings.length > 7 && (
                    <span className="font-sans-ui text-[10px] text-[var(--ink-soft)]">
                      +{siblings.length - 7}
                    </span>
                  )}
                  {siblings.length === 0 && (
                    <span className="font-sans-ui text-[10px] text-[var(--ink-soft)]">
                      No finishes yet
                    </span>
                  )}
                </span>
              </span>
            </button>
          );
        })}

        {allowCreate && (
          <button
            type="button"
            onClick={() => onSelectFamily("")}
            aria-pressed={isCreatingNew}
            className={`flex items-center gap-2.5 p-2.5 text-left border border-dashed transition-colors ${
              isCreatingNew
                ? "border-[var(--accent)] bg-[var(--accent)]/5 ring-1 ring-[var(--accent)]"
                : "border-[var(--ink)]/30 bg-white hover:border-[var(--accent)] hover:bg-[var(--paper)]"
            }`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-dashed border-[var(--accent)]/50 text-[var(--accent)] font-sans-ui text-lg font-medium">
              +
            </span>
            <span className="min-w-0">
              <span className="block font-sans-ui text-xs font-semibold text-[var(--ink)]">
                Create new family
              </span>
              <span className="block font-sans-ui text-[10px] text-[var(--ink-soft)]">
                New carving profile
              </span>
            </span>
          </button>
        )}
      </div>

      {selectedFamily && allowCreate && (
        <p className="inline-flex flex-wrap items-center gap-1.5 border border-[var(--ink)]/15 bg-[var(--stone)]/60 px-3 py-1.5 font-sans-ui text-xs text-[var(--ink)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#1d4e31]" />
          <span>
            Adding a finish variant to{" "}
            <strong>
              {selectedFamily.name}
              {selectedFamily.urduName ? ` · ${selectedFamily.urduName}` : ""}
            </strong>
          </span>
        </p>
      )}

      {isCreatingNew && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-[var(--ink)]/10 bg-[var(--paper)] p-3">
          <label className={labelClass}>
            <span className={labelTextClass}>New family name</span>
            <input
              value={newFamilyName}
              onChange={(e) => onNewFamilyNameChange?.(e.target.value)}
              placeholder="e.g. Ribbed Curve"
              className={fieldClass}
            />
          </label>
          <label className={labelClass}>
            <span className={labelTextClass}>Urdu family name</span>
            <input
              dir="rtl"
              lang="ur"
              value={newFamilyUrdu}
              onChange={(e) => onNewFamilyUrduChange?.(e.target.value)}
              placeholder="مثلاً: دھاری دار"
              className={`${fieldClass} font-urdu`}
            />
          </label>
        </div>
      )}
    </div>
  );
}
