"use client";

import { finishBackground } from "@/lib/finish-background";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import AdminShell from "@/components/admin/AdminShell";
import FrameCanvas from "@/components/FrameCanvas";
import FrameSwatch from "@/components/FrameSwatch";

import NanoBananaPipeline, {
  type SpriteAssetState,
} from "@/components/admin/NanoBananaPipeline";
import DefaultPricesModal from "@/components/admin/DefaultPricesModal";
import { SAMPLE_ARTWORKS, type FrameSizeSpec } from "@/lib/frames";
import type { MouldingMetadata } from "@/lib/prompt-templates";
import type {
  AdminFamily,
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
  profileDepthMm: string;
  accentHex: string;
  secondaryAccentHex: string;
  sortOrder: string;
  isActive: boolean;
  isInStock: boolean;
  sizeRules: SizeRuleDraft[];
};

type SidebarFilter = "all" | "live" | "hidden" | "out" | "missing";

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const PREVIEW_SIZE_CODES = ["5x7", "A4", "A3"];

function BulkPricing({draft,apply}:{draft:MouldingDraft;apply:(next:MouldingDraft)=>void}) {
  const [percent,setPercent] = useState("");
  const [target,setTarget] = useState("both");
  const rate = Number(percent);
  const valid = percent.trim()!=="" && Number.isFinite(rate) && rate!==0 && rate>-100 && rate<=1000;
  const changes = draft.sizeRules.map(rule=>{
    const empty = Number(rule.emptyPrice || rule.baseEmptyPricePkr);
    const framed = Number(rule.framedPrice || rule.baseFramedPricePkr);
    const adjust = (n:number)=>Math.round(n*(1+rate/100));
    const nextEmpty = target==="framed" ? empty : adjust(empty);
    const nextFramed = target==="empty" ? framed : adjust(framed);
    return {rule,empty,framed,nextEmpty,nextFramed};
  });
  const invalid = changes.some(c=>[c.nextEmpty,c.nextFramed].some(n=>!Number.isFinite(n)||n<0||n>10000000));
  const changed = changes.filter(c=>c.nextEmpty!==c.empty || c.nextFramed!==c.framed);
  return <details className="bg-stone-50 border border-black/10 rounded-lg p-3">
    <summary className="cursor-pointer font-medium">Adjust prices across sizes</summary>
    <p className="my-3 text-xs">Applies to this moulding only, including unavailable sizes. Adjusted defaults become fixed overrides. Save details to publish.</p>
    <div className="flex flex-wrap items-end gap-3">
      <select aria-label="Prices to adjust" className="bg-white border border-black/15" value={target} onChange={e=>setTarget(e.target.value)}>
        <option value="both">Both prices</option><option value="empty">Empty frames</option><option value="framed">Framed prints</option>
      </select>
      <label className="text-xs">Change (%)<input type="number" step="any" placeholder="10 or -5" className="block bg-white border border-black/15 px-3 min-h-11 w-32" value={percent} onChange={e=>setPercent(e.target.value)}/></label>
      <button type="button" className="bg-[#25372f] text-white px-3 min-h-11 disabled:opacity-50" disabled={!valid || invalid || !changed.length} onClick={()=>{
        apply({...draft,sizeRules:changes.map(({rule,empty,framed,nextEmpty,nextFramed})=>({
          ...rule,emptyPrice:nextEmpty===empty ? rule.emptyPrice : String(nextEmpty),
          framedPrice:nextFramed===framed ? rule.framedPrice : String(nextFramed),
        }))});
        setPercent("");
      }}>Apply to draft</button>
    </div>
    {percent && (!valid || invalid ? <p role="alert">Use a nonzero change above −100% and up to 1,000%. Prices must stay within PKR 0–10,000,000.</p> :
      <div className="mt-3 text-xs space-y-2 tabular-nums">
        {changed.map(c=><p key={c.rule.sizeId}><strong>{c.rule.sizeCode}</strong> · Empty {c.empty} → {c.nextEmpty} · Framed {c.framed} → {c.nextFramed}</p>)}
      </div>)}
  </details>;
}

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
    profileDepthMm: m.profileDepthMm != null ? String(m.profileDepthMm) : "",
    accentHex: m.accentHex,
    secondaryAccentHex: m.secondaryAccentHex ?? "",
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

function parseWholeNumber(value: string, label: string): number {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${label} must be a whole number.`);
  }
  return Number.parseInt(trimmed, 10);
}

function parseOptionalWholeNumber(
  value: string,
  label: string
): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${label} must be a whole number or left blank.`);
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
  const [search, setSearch] = useState("");
  const [grid, setGrid] = useState(true);
  const tabs = ["Overview", "Appearance", "Pricing", "Settings"] as const;
  const [tab, setTab] = useState<typeof tabs[number]>("Overview");
  const [familySearch, setFamilySearch] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const [fieldError, setFieldError] = useState<{ field: string; text: string } | null>(null);
  const [filter, setFilter] = useState<SidebarFilter>("all");

  const [busyAsset, setBusyAsset] = useState<FrameAssetKind | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Modals / Drawers / Accordions
  const [editingFamily, setEditingFamily] = useState<AdminFamily | null>(null);
  const [familyDraft, setFamilyDraft] = useState({ name: "", urduName: "" });
  const [familyBusy, setFamilyBusy] = useState(false);

  const [showDefaultPricesModal, setShowDefaultPricesModal] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [previewState, setPreviewState] = useState<"loading" | "ready" | "error" | "slow">("loading");
  useEffect(() => {
    if (grid || previewState !== "loading") return;
    const timeout = window.setTimeout(() => setPreviewState("slow"), 10000);
    return () => window.clearTimeout(timeout);
  }, [grid, previewState, previewAttempt, selectedId]);

  // Preview micro-toggles
  const [previewMode, setPreviewMode] = useState<"empty" | "framed">("framed");
  const [previewSizeCode, setPreviewSizeCode] = useState("A4");
  const [showSheenDepth, setShowSheenDepth] = useState(false);
  const [cornerZoom, setCornerZoom] = useState(false);

  // Nano Banana slide-over drawer (edit mode)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerRail, setDrawerRail] = useState<SpriteAssetState | null>(null);
  const [drawerDepth, setDrawerDepth] = useState<SpriteAssetState | null>(null);
  const [drawerKeepBg, setDrawerKeepBg] = useState(false);
  const [drawerBusy, setDrawerBusy] = useState(false);

  const drawerRailUrlRef = useRef<string | null>(null);
  const drawerDepthUrlRef = useRef<string | null>(null);

  useEffect(() => {
    drawerRailUrlRef.current = drawerRail?.url ?? null;
  }, [drawerRail]);
  useEffect(() => {
    drawerDepthUrlRef.current = drawerDepth?.url ?? null;
  }, [drawerDepth]);
  useEffect(() => {
    return () => {
      if (drawerRailUrlRef.current) URL.revokeObjectURL(drawerRailUrlRef.current);
      if (drawerDepthUrlRef.current)
        URL.revokeObjectURL(drawerDepthUrlRef.current);
    };
  }, []);

  const flash = useCallback((tone: "ok" | "error", text: string) => {
    setNotice({ tone, text });
  }, []);

  const applyMoulding = useCallback((m: AdminMoulding | null) => {
    if (!m) {
      setSelectedId(null);
      setDraft(null);
      return;
    }
    setSelectedId(m.id);
    setDraft(toDraft(m));
  }, []);

  const applyLoadedFrames = useCallback(
    (frames: AdminFramesData) => {
      setData(frames);
      const params =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search)
          : null;
      const wanted = params?.get("moulding") ?? null;
      const first =
        frames.mouldings.find((m) => m.id === wanted) ??
        frames.mouldings[0] ??
        null;
      applyMoulding(first);
      setGrid(!wanted || first?.id !== wanted);
      if (params?.get("warning")) setTab("Appearance");

      const warning = params?.get("warning");
      if (warning && warning.startsWith("sprite_failed:")) {
        const failed = warning.replace("sprite_failed:", "").replace(",", " + ");
        flash(
          "error",
          `Moulding created, but the ${failed} sprite upload failed. Retry uploading it below.`
        );
      } else if (params?.get("created") === "1" && first) {
        flash("ok", `Created ${first.name}.`);
      }
    },
    [applyMoulding, flash]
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

  const isDirty = useMemo(() => {
    if (!selected || !draft) return false;
    return JSON.stringify(draft) !== JSON.stringify(toDraft(selected));
  }, [selected, draft]);

  useEffect(() => {
    if (!isDirty && !drawerRail && !drawerDepth) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, drawerRail, drawerDepth]);

  const selectedFamily = useMemo(
    () =>
      selected && draft
        ? data?.families.find((f) => f.id === draft.familyId) ?? null
        : null,
    [data, selected, draft]
  );

  const familiesWithMouldings = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.families
      .map((family) => ({
        family,
        mouldings: data.mouldings.filter((m) => {
          if (m.familyId !== family.id) return false;
          if (
            q &&
            !m.name.toLowerCase().includes(q) &&
            !m.finishTag.toLowerCase().includes(q) &&
            !(m.sku ?? "").toLowerCase().includes(q)
          ) {
            return false;
          }
          const isLive = Boolean(m.railUrl) && m.isActive;
          if (filter === "missing" && m.railUrl) return false;
          if (filter === "live" && !isLive) return false;
          if (filter === "hidden" && isLive) return false;
          if (filter === "out" && m.isInStock) return false;
          return true;
        }),
      }))
      .filter((group) => group.mouldings.length > 0);
  }, [data, search, filter]);

  const previewSizes = useMemo(() => {
    if (!data) return [];
    const preferred = PREVIEW_SIZE_CODES.map((code) =>
      data.sizes.find((s) => s.code.toLowerCase() === code.toLowerCase())
    ).filter((s): s is FrameSizeSpec => Boolean(s));
    return preferred.length > 0 ? preferred : data.sizes.slice(0, 3);
  }, [data]);

  const activePreviewSize =
    previewSizes.find(
      (s) => s.code.toLowerCase() === previewSizeCode.toLowerCase()
    ) ??
    previewSizes[0] ??
    null;

  const livePreviewSkin = useMemo(() => {
    if (!selected?.previewSkin || !draft) return null;
    const parsedDepth = draft.profileDepthMm.trim()
      ? Number.parseInt(draft.profileDepthMm, 10)
      : undefined;
    return {
      ...selected.previewSkin,
      name: draft.name || selected.previewSkin.name,
      subtitle: draft.subtitle,
      finishTag: draft.finishTag || selected.previewSkin.finishTag,
      filterCss: draft.filterCss.trim() || "none",
      faceWidthMm:
        Number.parseInt(draft.faceWidthMm, 10) ||
        selected.previewSkin.faceWidthMm,
      profileDepthMm:
        parsedDepth && Number.isFinite(parsedDepth)
          ? parsedDepth
          : selected.previewSkin.profileDepthMm,
      secondaryAccentHex: draft.secondaryAccentHex,
      accentHex: HEX_RE.test(draft.accentHex)
        ? draft.accentHex
        : selected.previewSkin.accentHex,
    };
  }, [selected, draft]);

  const allOfferedUnavailable = useMemo(() => {
    if (!draft) return false;
    const offered = draft.sizeRules.filter((r) => r.isAvailable);
    return offered.length === 0 || offered.every((r) => !r.isInStock);
  }, [draft]);

  const openProduct = (product: AdminMoulding | null) => {
    if (saving || busyAsset) return;
    if ((isDirty || drawerRail || drawerDepth) && !window.confirm("Discard unsaved changes to " + selected?.name + "?")) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("warning");
    url.searchParams.delete("created");
    if (product) url.searchParams.set("moulding", product.id);
    else url.searchParams.delete("moulding");
    window.history.replaceState(null, "", url);
    setGrid(!product);
    setTab("Overview");
    setFamilySearch("");
    setShowAdvanced(false);
    setFieldError(null);
    setNotice(null);
    setCornerZoom(false);
    setShowSheenDepth(false);
    for (const asset of [drawerRail, drawerDepth]) if (asset) URL.revokeObjectURL(asset.url);
    setDrawerRail(null);
    setDrawerDepth(null);
    applyMoulding(product);
    window.scrollTo(0, 0);
  };

  const showFieldError = (field: string, text: string) => {
    if (field === "sortOrder") setShowAdvanced(true);
    const input = formRef.current?.elements.namedItem(field);
    if (field === "sortOrder" && !input) {
      setTab("Settings");
      setFieldError({ field, text });
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>('[name="sortOrder"]')?.focus());
      return;
    }
    if (!(input instanceof HTMLInputElement)) {
      flash("error", text);
      return;
    }
    const section = input.closest<HTMLElement>("[data-panel]")?.dataset.panel;
    setTab(tabs.find(t => t === section) ?? "Overview");
    setFieldError({ field, text });
    requestAnimationFrame(() => {
      input.focus();
      input.scrollIntoView({ block: "center" });
    });
  };

  const handleSaveDetails = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selected || !draft || saving || busyAsset || !isDirty) return;
    setNotice(null);
    setFieldError(null);
    const invalid = formRef.current?.querySelector<HTMLInputElement>("input:invalid");
    if (invalid) {
      showFieldError(invalid.name, invalid.title || invalid.validationMessage);
      return;
    }
    let faceWidthMm: number;
    let rabbetDepthMm: number;
    let profileDepthMm: number | null;
    let sortOrder: number;
    const sizeRules: Array<{
      sizeId: string;
      isAvailable: boolean;
      isInStock: boolean;
      emptyPricePkr: number | null;
      framedPricePkr: number | null;
    }> = [];
    let currentField = "faceWidthMm";
    try {
      faceWidthMm = parseWholeNumber(draft.faceWidthMm, "Face width");
      currentField = "rabbetDepthMm";
      rabbetDepthMm = parseWholeNumber(draft.rabbetDepthMm, "Rabbet depth");
      currentField = "profileDepthMm";
      profileDepthMm = parseOptionalWholeNumber(
        draft.profileDepthMm,
        "Profile depth"
      );
      currentField = "sortOrder";
      sortOrder = parseWholeNumber(draft.sortOrder, "Sort order");
      for (const [index, rule] of draft.sizeRules.entries()) {
        const priceFor = (key: "emptyPrice" | "framedPrice") => {
          currentField = key + index;
          const label = rule.sizeCode + (key === "emptyPrice" ? " empty frame price" : " framed print price");
          const price = parseOptionalPrice(rule[key], label);
          if (price !== null && price > 10000000) throw new Error("Maximum price is PKR 10,000,000.");
          return price;
        };
        sizeRules.push({
          sizeId: rule.sizeId,
          isAvailable: rule.isAvailable,
          isInStock: rule.isInStock,
          emptyPricePkr: priceFor("emptyPrice"),
          framedPricePkr: priceFor("framedPrice"),
        });
      }
    } catch (err) {
      showFieldError(currentField, err instanceof Error ? err.message : "Check the form values.");
      return;
    }
    if (draft.name.trim().length < 2 || !draft.finishTag.trim()) {
      if (draft.name.trim().length < 2) showFieldError("name", "Enter at least two characters for the moulding name.");
      else showFieldError("finishTag", "Enter a finish name, such as Onyx Gold.");
      return;
    }
    if (draft.secondaryAccentHex.trim() && !HEX_RE.test(draft.secondaryAccentHex.trim())) {
      showFieldError("secondaryAccentHex", "Enter a second colour like #B88C42 or leave it blank.");
      return;
    }
    if (!HEX_RE.test(draft.accentHex.trim())) {
      showFieldError("accentHex", "Accent colour must be a hex value like #7b5a34.");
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
          profileDepthMm,
          accentHex: draft.accentHex.trim(),
          secondaryAccentHex: draft.secondaryAccentHex.trim() || null,
          sortOrder,
          isActive: draft.isActive,
          isInStock: draft.isInStock,
          sizeRules: JSON.stringify(draft.sizeRules) === JSON.stringify(toDraft(selected).sizeRules) ? undefined : sizeRules,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: AdminFramesData;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.data) {
        const issue = (body as { issues?: { path: string; message: string }[] }).issues?.[0];
        if (issue) {
          const field = issue.path.replace(/^sizeRules\.(\d+)\.(emptyPrice|framedPrice)Pkr$/, "$2$1");
          showFieldError(field, issue.message);
        } else if (res.status === 401) {
          flash("error", "Session expired. Sign in again in another tab, then retry here to keep your edits.");
        }
        else flash("error", (body.error || "Save failed (HTTP " + res.status + ").") + " Your edits are still here.");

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
      flash("error", "Could not confirm the save. Check your connection and retry. Your edits are still here.");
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
      setGrid(true);
      applyMoulding(null);
      window.history.replaceState(null, "", "/admin/frames");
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
      flash(
        "ok",
        `${kind[0].toUpperCase()}${kind.slice(1)} sprite uploaded. Storefront updated.`
      );
    } catch {
      flash("error", `Network error while uploading the ${kind} sprite.`);
    } finally {
      setBusyAsset(null);
    }
  };

  const handleAssetRemove = async (kind: FrameAssetKind) => {
    if (!selected) return;
    const confirmed = window.confirm(
      `Remove the ${kind} sprite from ${selected.name}?`
    );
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

  const handleApplyDrawerSprites = async () => {
    if (!selected || (!drawerRail && !drawerDepth)) return;
    setDrawerBusy(true);
    setNotice(null);
    try {
      let latestData: AdminFramesData | null = null;
      const uploaded: string[] = [];
      const failed: string[] = [];

      const send = async (kind: "rail" | "depth", file: File) => {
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
        if (res.ok && body.ok && body.data) {
          latestData = body.data;
          uploaded.push(kind);
        } else {
          failed.push(kind + " — " + (body.error || "Upload failed (HTTP " + res.status + "). Check the file and retry."));
        }
      };

      if (drawerRail) await send("rail", drawerRail.file);
      if (drawerDepth) await send("depth", drawerDepth.file);

      if (latestData) setData(latestData);
      if (uploaded.includes("rail") && drawerRail) {
        URL.revokeObjectURL(drawerRail.url);
        setDrawerRail(null);
      }
      if (uploaded.includes("depth") && drawerDepth) {
        URL.revokeObjectURL(drawerDepth.url);
        setDrawerDepth(null);
      }
      if (failed.length) {
        flash("error", failed.join(" "));
      } else {
        setDrawerOpen(false);
        flash("ok", "Updated " + uploaded.join(" and ") + " for " + selected.name + ".");
      }
    } catch {
      flash("error", "Upload interrupted. Check your connection and retry the selected files.");
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleDrawerMetadata = (
    md: MouldingMetadata,
    meta: { matchedFamily: AdminFamily | null }
  ) => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            accentHex: md.accentHex || prev.accentHex,
            secondaryAccentHex: md.secondaryAccentHex === undefined ? prev.secondaryAccentHex : md.secondaryAccentHex ?? "",
            name: md.name || prev.name,
            nameUrdu: md.nameUrdu || prev.nameUrdu,
            finishTag: md.finishTag || prev.finishTag,
            subtitle: md.subtitle || prev.subtitle,
            sku: md.sku || prev.sku,
            faceWidthMm: md.faceWidthMm
              ? String(md.faceWidthMm)
              : prev.faceWidthMm,
            profileDepthMm: md.profileDepthMm
              ? String(md.profileDepthMm)
              : prev.profileDepthMm,
            familyId: meta.matchedFamily?.id ?? prev.familyId,
          }
        : prev
    );
  };

  const handleSaveFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFamily || !familyDraft.name.trim()) return;
    setFamilyBusy(true);
    try {
      const res = await fetch(`/api/admin/families/${editingFamily.id}`, {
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
      setEditingFamily(null);
      flash("ok", "Family updated.");
    } catch {
      flash("error", "Network error while updating the family.");
    } finally {
      setFamilyBusy(false);
    }
  };

  const updateRule = (sizeId: string, patch: Partial<SizeRuleDraft>) => {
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

  const toggleAllRules = (field: "isAvailable" | "isInStock") => {
    setDraft((prev) => {
      if (!prev) return prev;
      const allChecked = prev.sizeRules.every((r) => r[field]);
      return {
        ...prev,
        sizeRules: prev.sizeRules.map((r) => ({ ...r, [field]: !allChecked })),
      };
    });
  };

  const primaryAssets: Array<{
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
      ]
    : [];

  return (
    <AdminShell
      heading={grid ? "Frames & mouldings" : draft?.name || selected?.name || "Edit moulding"}
      description={grid ? "Choose a finish to edit or add one to a family." : [selectedFamily?.name, draft?.sku, selected?.orderItemCount + " order items"].filter(Boolean).join(" · ")}
      actions={grid ? (
        <Link
          href="/admin/frames/new"
          className="inline-flex min-h-11 items-center px-4 bg-[var(--accent)] text-[var(--paper)] font-sans-ui text-sm font-medium hover:bg-[var(--accent-soft)] transition-colors"
        >
          + New moulding
        </Link>
        ) : <button disabled={saving || !!busyAsset} onClick={() => openProduct(null)} className="border px-4 min-h-11">← All products</button>}
    >
      {grid && notice && (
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
        <div
          className={`grid grid-cols-1 lg:grid-cols-12 gap-6 items-start ${
            isDirty ? "pb-20" : ""
          }`}
        >
          {/* Library sidebar */}
          {grid ? <aside className="lg:col-span-12 bg-white border border-black/10">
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
                className="w-full min-h-10 border border-[var(--ink)]/20 px-3 py-1.5 font-sans-ui text-sm bg-white focus:outline-none focus:border-[var(--ink)]"
              />
              <div className="flex flex-wrap gap-1 font-sans-ui text-[11px]">
                {(
                  [
                    ["all", "All"],
                    ["live", "Live"],
                    ["hidden", "Hidden"],
                    ["out", "Out of stock"],
                    ["missing", "Needs rail"],
                  ] as Array<[SidebarFilter, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={filter===key}
                    onClick={() => setFilter(key)}
                    className={`min-h-9 px-2 border transition-colors ${
                      filter === key
                        ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]"
                        : "border-[var(--ink)]/15 bg-white text-[var(--ink-soft)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="font-sans-ui text-[11px] text-[var(--ink-soft)]">
                {data.mouldings.length} mouldings · {data.families.length}{" "}
                families · {data.sizes.length} sizes
              </p>
            </div>

            <div className="divide-y divide-[var(--ink)]/10">
              {familiesWithMouldings.length === 0 && (
                <p className="p-4 font-sans-ui text-xs text-[var(--ink-soft)]">
                  No mouldings match your filter.
                </p>
              )}
              {familiesWithMouldings.map(({ family, mouldings }) => (
                <div key={family.id} className="p-2 space-y-1">
                  <div className="flex items-center justify-between gap-1.5 px-1.5 py-1">
                    <div className="min-w-0">
                      <p className="font-sans-ui text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)] truncate">
                        {family.name}
                      </p>
                      {family.urduName && (
                        <p
                          dir="rtl"
                          lang="ur"
                          className="font-urdu text-xs text-[var(--accent)] leading-tight truncate"
                        >
                          {family.urduName}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Link
                        href={`/admin/frames/new?familyId=${encodeURIComponent(
                          family.id
                        )}`}
                        className="px-3 py-2 font-sans-ui text-xs font-semibold text-[#25372f] border border-[var(--ink)]/15 hover:border-[var(--ink)] hover:text-[var(--ink)]"
                        title={`Add a finish variant to ${family.name}`}
                      >
                        + Add finish
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFamily(family);
                          setFamilyDraft({
                            name: family.name,
                            urduName: family.urduName ?? "",
                          });
                        }}
                        aria-label={`Edit ${family.name} family`}
                        title="Edit family name & Urdu"
                        className="p-1 text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        <svg
                          viewBox="0 0 16 16"
                          className="h-3.5 w-3.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                        >
                          <path d="M11.5 2.5l2 2-8 8H3.5v-2l8-8z" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  <div className="catalogue-grid">
                  {mouldings.map((m) => {

                    const published = Boolean(m.railUrl) && m.isActive;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => openProduct(m)}
                        className="w-full text-left flex items-center gap-2.5 p-2 border transition-colors hover:bg-[var(--stone)]/50"
                      >
                        <span className="relative h-9 w-9 shrink-0 bg-[var(--stone)] border border-[var(--ink)]/10 flex items-center justify-center overflow-hidden">
                          {m.previewSkin && m.railUrl ? (
                            <FrameSwatch skin={m.previewSkin} resolution={108} />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="h-4 w-4 rounded-full border border-black/15"
                              style={{ background: finishBackground(m) }}
                            />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-sans-ui text-xs font-medium">
                            {m.name}
                          </span>
                          <span className="block truncate font-sans-ui text-[10px] text-[var(--ink-soft)]">
                            <span className="inline-block w-3 h-3 rounded-full border border-black/15 align-middle mr-1" style={{background:finishBackground(m)}} />{m.finishTag}
                            {m.sku ? ` · ${m.sku}` : ""}
                          </span>
                          <span className="mt-0.5 flex flex-wrap gap-1 font-sans-ui text-[9px]">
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
                                ? "Hidden"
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
                </div>
              ))}
            </div>
          </aside> : selected && draft ? (
            <div className="lg:col-span-12 min-w-0 space-y-4">
              <div className="sticky top-16 z-20 bg-white border border-black/10 px-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <nav aria-label="Product editor" className="flex overflow-x-auto gap-3">
                    {tabs.map(t => <button key={t} type="button" aria-pressed={tab === t}
                      className={"min-h-12 text-sm border-b-2 px-1 " + (tab === t ? "border-[#25372f] font-semibold" : "border-transparent text-black/60")}
                      onClick={() => { setTab(t); window.scrollTo(0, 0); }}>{t}</button>)}
                  </nav>
                  <div className="flex gap-3 items-center py-2 text-sm">
                    {isDirty && <button disabled={saving} onClick={() => { applyMoulding(selected); setFieldError(null); setNotice(null); }}>Discard</button>}
                    <button form="product-fields" disabled={!isDirty || saving || !!busyAsset}
                      className="bg-[#25372f] text-white min-h-10 px-4 disabled:opacity-50">
                      {saving ? "Saving…" : "Save changes"}
                    </button>
                  </div>
                </div>
      {!drawerOpen && notice && (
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
              </div>
              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <section className="bg-white border border-black/10 p-4 space-y-4 min-w-0 xl:sticky xl:top-36">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Studio preview</h2>
                    <div className="flex flex-wrap gap-2 font-sans-ui text-[11px]">
                      <span
                        className={`px-2.5 py-1 border ${
                          draft.isActive
                            ? "border-[#1d4e31]/30 bg-[#e7efe9] text-[#1d4e31]"
                            : "border-[var(--ink)]/15 bg-[var(--stone)] text-[var(--ink-soft)]"
                        }`}
                      >
                        {draft.isActive ? "Active in Studio" : "Hidden"}
                      </span>
                      <span
                        className={`px-2.5 py-1 border ${
                          draft.isInStock && !allOfferedUnavailable
                            ? "border-[#1d4e31]/30 bg-[#e7efe9] text-[#1d4e31]"
                            : "border-[var(--accent)]/25 bg-[var(--accent)]/5 text-[var(--accent)]"
                        }`}
                      >
                        {draft.isInStock && !allOfferedUnavailable
                          ? "In stock"
                          : "Sold out"}
                      </span>
                    </div>
                  </div>


                    {/* Live Preview with micro-toggles */}
                    <div className="space-y-2.5">
                      <div className="bg-[var(--stone)]/70 border border-[var(--ink)]/10 p-3 overflow-hidden">
                        <div className="relative w-full h-[280px] md:h-[320px] overflow-hidden">
                          {livePreviewSkin && activePreviewSize ? (
                            <>
                            <FrameCanvas
                              key={previewAttempt}
                              onPreviewState={setPreviewState}
                              skin={livePreviewSkin}
                              size={activePreviewSize}
                              orientation="portrait"
                              mode={previewMode}
                              artworkSrc={
                                previewMode === "framed"
                                  ? SAMPLE_ARTWORKS[0].src
                                  : null
                              }
                              showDepthLight={showSheenDepth}
                              showGlassSheen={showSheenDepth}
                              cornerZoom={cornerZoom}
                            />
                            {previewState !== "ready" && (
                              <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center text-sm p-5 bg-[#eeeae2]">
                                {previewState === "loading" ? "Loading frame preview…" :
                                  previewState === "slow" ? "The preview is taking longer than usual. You can keep editing." :
                                  "The rail image could not load. Retry or check the file in Appearance."}
                                {previewState !== "loading" && (
                                  <button type="button" className="min-h-10 border px-3 bg-white" onClick={() => setPreviewAttempt(n => n + 1)}>Retry preview</button>
                                )}
                              </div>
                            )}
                            </>
                          ) : (
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center gap-2 font-sans-ui text-sm text-[var(--ink-soft)] px-6">
                              <span
                                aria-hidden="true"
                                className="w-12 h-12 rounded-full border border-black/15"
                                style={{ background: finishBackground(draft) }}
                              />
                              <p className="font-medium text-[var(--ink)]">
                                Rail sprite required
                              </p>
                              <p className="text-xs max-w-[36ch]">
                                Upload the seamless horizontal rail PNG to activate the live Studio preview.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 font-sans-ui text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPreviewMode("empty")}
                          className={`px-2.5 py-1 border ${
                            previewMode === "empty"
                              ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]"
                              : "border-[var(--ink)]/20 bg-white hover:bg-[var(--stone)]"
                          }`}
                        >
                          Empty
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode("framed")}
                          className={`px-2.5 py-1 border ${
                            previewMode === "framed"
                              ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]"
                              : "border-[var(--ink)]/20 bg-white hover:bg-[var(--stone)]"
                          }`}
                        >
                          Sample Photo
                        </button>
                        <span className="mx-1 h-4 border-r border-[var(--ink)]/15" />
                        {previewSizes.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setPreviewSizeCode(s.code)}
                            className={`px-2 py-1 border ${
                              activePreviewSize?.id === s.id
                                ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]"
                                : "border-[var(--ink)]/20 bg-white hover:bg-[var(--stone)]"
                            }`}
                          >
                            {s.code.replace("x", "×")}
                          </button>
                        ))}
                        <span className="mx-1 h-4 border-r border-[var(--ink)]/15" />
                        <button
                          type="button"
                          onClick={() => setShowSheenDepth((v) => !v)}
                          aria-pressed={showSheenDepth}
                          className={`px-2.5 py-1 border ${
                            showSheenDepth
                              ? "border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] font-medium"
                              : "border-[var(--ink)]/15 bg-white text-[var(--ink-soft)]"
                          }`}
                        >
                          Test Sheen &amp; Depth
                        </button>
                        <button
                          type="button"
                          onClick={() => setCornerZoom((v) => !v)}
                          aria-pressed={cornerZoom}
                          className={`px-2.5 py-1 border ${
                            cornerZoom
                              ? "border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] font-medium"
                              : "border-[var(--ink)]/15 bg-white text-[var(--ink-soft)]"
                          }`}
                        >
                          Corner zoom
                        </button>
                      </div>
                  </div>
                </section>
                <section className="min-w-0 bg-white border border-black/10 p-5 space-y-5">
                  <h2 className="font-semibold text-xl">{tab}</h2>
                  {tab === "Appearance" && <>
                    <p className="text-sm">File changes take effect immediately. Save dimensions separately.</p>
                    {/* Primary Sprites + Nano Banana drawer trigger */}
                    <div className=" space-y-3">
                      {primaryAssets.map(({ kind, title, target, url }) => {
                        const busy = busyAsset === kind;
                        return (
                          <div
                            key={kind}
                            className="border border-[var(--ink)]/10 p-3 flex gap-3 items-center bg-[var(--paper)]/60"
                          >
                            <div className="w-16 h-16 shrink-0 bg-white border border-[var(--ink)]/10 flex items-center justify-center overflow-hidden">
                              {url ? (
                                <img
                                  src={url}
                                  alt={`${title} preview`}
                                  className="w-full h-full object-cover"
                                />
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
                                      void handleAssetUpload(kind, file);
                                    }}
                                    className="sr-only"
                                  />
                                </label>
                                {url && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleAssetRemove(kind)}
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

                      <button
                        type="button"
                        onClick={() => { setNotice(null); setDrawerOpen(true); }}
                        className="w-full min-h-10 border border-[var(--ink)]/25 bg-white px-3 font-sans-ui text-xs font-medium text-[var(--ink)] hover:bg-[var(--stone)] transition-colors"
                      >
                        Clean / regenerate with Nano Banana
                      </button>
                    </div>
                  </>}
                  <form ref={formRef} id="product-fields" noValidate onSubmit={handleSaveDetails}
                    onChange={() => { setFieldError(null); setNotice(null); }}>
                    <fieldset disabled={saving} className="min-w-0">
                    <div hidden={tab !== "Overview"} data-panel="Overview">
                    <details className="mb-5 border-b border-black/10 pb-4">
                      <summary className="cursor-pointer text-sm">Family · <strong>{selectedFamily?.name}</strong> — Change</summary>
                      <input className={fieldClass} type="search" aria-label="Search families" placeholder="Search families" value={familySearch} onChange={e => setFamilySearch(e.target.value)} />
                      <div className="max-h-48 overflow-y-auto">
                        {data.families.filter(f => [f.name, f.urduName].join(" ").toLowerCase().includes(familySearch.trim().toLowerCase())).map(f =>
                          <button key={f.id} type="button" className="block w-full text-left p-2 hover:bg-black/5" aria-pressed={draft.familyId === f.id}
                            onClick={e => { setDraft({...draft, familyId: f.id}); setFamilySearch(""); e.currentTarget.closest("details")?.removeAttribute("open"); }}>
                            {draft.familyId === f.id && "✓ "}{f.name} {f.urduName}
                          </button>)}
                      </div>
                    </details>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className={labelClass}>
                        <span className={labelTextClass}>Moulding name</span>
                        <input
                          required
                          name="name" maxLength={120} aria-invalid={fieldError?.field === "name"} value={draft.name}
                          onChange={(e) =>
                            setDraft({ ...draft, name: e.target.value })
                          }
                          className={fieldClass}
                        />
                          {fieldError?.field === "name" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>Urdu name</span>
                        <input
                          dir="rtl"
                          lang="ur"
                          name="nameUrdu" maxLength={120} aria-invalid={fieldError?.field === "nameUrdu"} value={draft.nameUrdu}
                          onChange={(e) =>
                            setDraft({ ...draft, nameUrdu: e.target.value })
                          }
                          placeholder="نقشِ کہن"
                          className={`${fieldClass} font-urdu`}
                        />
                          {fieldError?.field === "nameUrdu" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>
                          Finish / colour name
                        </span>
                        <input
                          required
                          name="finishTag" maxLength={60} aria-invalid={fieldError?.field === "finishTag"} value={draft.finishTag}
                          onChange={(e) =>
                            setDraft({ ...draft, finishTag: e.target.value })
                          }
                          className={fieldClass}
                        />
                          {fieldError?.field === "finishTag" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>SKU (internal)</span>
                        <input
                          name="sku" maxLength={60} aria-invalid={fieldError?.field === "sku"} value={draft.sku}
                          onChange={(e) =>
                            setDraft({ ...draft, sku: e.target.value })
                          }
                          className={fieldClass}
                        />
                          {fieldError?.field === "sku" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                      </label>

                      <label className={labelClass}>
                        <span className={labelTextClass}>
                          Accent colour (hex)
                        </span>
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
                            name="accentHex" aria-invalid={fieldError?.field === "accentHex"} value={draft.accentHex}
                            onChange={(e) =>
                              setDraft({ ...draft, accentHex: e.target.value })
                            }
                            className={fieldClass}
                          />
                          {fieldError?.field === "accentHex" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                        </div>
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>
                          Second colour (optional)
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label="Second colour picker"
                            value={
                              HEX_RE.test(draft.secondaryAccentHex)
                                ? draft.secondaryAccentHex
                                : "#7b5a34"
                            }
                            onChange={(e) =>
                              setDraft({ ...draft, secondaryAccentHex: e.target.value })
                            }
                            className="h-11 w-12 border border-[var(--ink)]/20 bg-white p-1"
                          />
                          <input
                            name="secondaryAccentHex" aria-invalid={fieldError?.field === "secondaryAccentHex"} value={draft.secondaryAccentHex}
                            placeholder="Blank for one colour"
                            onChange={(e) =>
                              setDraft({ ...draft, secondaryAccentHex: e.target.value })
                            }
                            className={fieldClass}
                          />
                          {fieldError?.field === "secondaryAccentHex" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                        </div>
                      </label>
                      <label className={`${labelClass} sm:col-span-2`}>
                        <span className={labelTextClass}>
                          Subtitle / description
                        </span>
                        <input
                          name="subtitle" maxLength={280} aria-invalid={fieldError?.field === "subtitle"} value={draft.subtitle}
                          onChange={(e) =>
                            setDraft({ ...draft, subtitle: e.target.value })
                          }
                          className={fieldClass}
                        />
                          {fieldError?.field === "subtitle" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                      </label>
                    </div>
                    </div>
                    <div hidden={tab !== "Appearance"} data-panel="Appearance">
                      <div className="grid sm:grid-cols-2 gap-4">
                      <label className={labelClass}>
                        <span className={labelTextClass}>Face width (mm)</span>
                        <input
                          type="number"
                          min={5}
                          max={300}
                          name="faceWidthMm" aria-invalid={fieldError?.field === "faceWidthMm"} value={draft.faceWidthMm}
                          onChange={(e) =>
                            setDraft({ ...draft, faceWidthMm: e.target.value })
                          }
                          className={fieldClass}
                        />
                          {fieldError?.field === "faceWidthMm" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>
                          Rabbet depth (mm)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          name="rabbetDepthMm" aria-invalid={fieldError?.field === "rabbetDepthMm"} value={draft.rabbetDepthMm}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              rabbetDepthMm: e.target.value,
                            })
                          }
                          className={fieldClass}
                        />
                          {fieldError?.field === "rabbetDepthMm" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                      </label>
                      <label className={labelClass}>
                        <span className={labelTextClass}>
                          Profile depth / thickness (mm)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          name="profileDepthMm" aria-invalid={fieldError?.field === "profileDepthMm"} value={draft.profileDepthMm}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              profileDepthMm: e.target.value,
                            })
                          }
                          placeholder="Optional (e.g. 28)"
                          className={fieldClass}
                        />
                          {fieldError?.field === "profileDepthMm" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                      </label>
                      </div>
                    </div>
                    <div hidden={tab !== "Pricing"} data-panel="Pricing">
                    <p className="text-sm mb-4">Prices in PKR. Leave a price blank to use its default.</p>
                    <div id="pricing" className="scroll-mt-20 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-sans-ui text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)]">
                            Size availability &amp; price overrides
                          </h3>
                          <p className="font-sans-ui text-[11px] text-[var(--ink-soft)]">
                            Available unchecked = displays &ldquo;Sold out&rdquo; in Studio.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowDefaultPricesModal(true)}
                          className="font-sans-ui text-xs font-medium text-[var(--ink)] underline underline-offset-4 hover:text-[var(--accent)]"
                        >
                          Edit default prices ↗
                        </button>
                      </div>
                      <BulkPricing key={selected.id} draft={draft} apply={setDraft}/>
                      <div className="overflow-x-auto border border-[var(--ink)]/10">
                        <table className="w-full text-left font-sans-ui text-xs">
                          <thead className="bg-[var(--stone)]/60 text-[var(--ink-soft)]">
                            <tr>
                              <th className="py-2.5 px-3 font-medium">Size</th>
                              <th className="py-2.5 px-3 font-medium text-center">
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={draft.sizeRules.every(
                                      (r) => r.isAvailable
                                    )}
                                    onChange={() =>
                                      toggleAllRules("isAvailable")
                                    }
                                    className="w-3.5 h-3.5 accent-[var(--ink)]"
                                  />
                                  <span>Show in Studio</span>
                                </label>
                              </th>
                              <th className="py-2.5 px-3 font-medium text-center">
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={draft.sizeRules.every(
                                      (r) => r.isInStock
                                    )}
                                    onChange={() => toggleAllRules("isInStock")}
                                    className="w-3.5 h-3.5 accent-[var(--ink)]"
                                  />
                                  <span>Available</span>
                                </label>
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
                            {draft.sizeRules.map((rule, index) => (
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
                                    aria-label={`Show ${rule.sizeLabel} in Studio`}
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
                                    aria-label={`${rule.sizeLabel} available`}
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
                                    name={"emptyPrice" + index} aria-invalid={fieldError?.field === "emptyPrice" + index} value={rule.emptyPrice}
                                    onChange={(e) =>
                                      updateRule(rule.sizeId, {
                                        emptyPrice: e.target.value,
                                      })
                                    }
                                    placeholder={`Default ${rule.baseEmptyPricePkr.toLocaleString()}`}
                                    className="w-full min-h-10 border border-[var(--ink)]/20 px-2.5 py-1.5 bg-white text-xs"
                                  />
                          {fieldError?.field === "emptyPrice" + index && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                                </td>
                                <td className="py-2 px-3">
                                  <input
                                    inputMode="numeric"
                                    aria-label={`${rule.sizeLabel} framed print price override`}
                                    name={"framedPrice" + index} aria-invalid={fieldError?.field === "framedPrice" + index} value={rule.framedPrice}
                                    onChange={(e) =>
                                      updateRule(rule.sizeId, {
                                        framedPrice: e.target.value,
                                      })
                                    }
                                    placeholder={`Default ${rule.baseFramedPricePkr.toLocaleString()}`}
                                    className="w-full min-h-10 border border-[var(--ink)]/20 px-2.5 py-1.5 bg-white text-xs"
                                  />
                          {fieldError?.field === "framedPrice" + index && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    </div>
                    <div hidden={tab !== "Settings"} data-panel="Settings" className="space-y-5">
                    {/* Master visibility & stock override */}
                    <div className="flex flex-wrap items-center gap-5 border border-[var(--ink)]/10 bg-[var(--paper)]/70 px-4 py-3 font-sans-ui text-sm">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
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
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.isInStock}
                          onChange={(e) =>
                            setDraft({ ...draft, isInStock: e.target.checked })
                          }
                          className="w-4 h-4 accent-[var(--ink)]"
                        />
                        <span>
                          In stock{" "}
                          <span className="text-xs text-[var(--ink-soft)]">
                            (master override)
                          </span>
                        </span>
                      </label>
                      {draft.isInStock && allOfferedUnavailable && (
                        <span className="text-xs font-medium text-[var(--accent)]">
                          ⚠ All offered sizes below are unavailable — customers will see “Sold out”.
                        </span>
                      )}
                    </div>

                    {/* Size availability & pricing */}
                    <div className="border border-[var(--ink)]/15 bg-[var(--paper)]/50">
                      <button
                        type="button"
                        onClick={() => setShowAdvanced((v) => !v)}
                        aria-expanded={showAdvanced}
                        className="w-full flex items-center justify-between px-4 py-3 font-sans-ui text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        <span>Advanced &amp; Display</span>
                        <span>{showAdvanced ? "▴" : "▾"}</span>
                      </button>
                      {showAdvanced && (
                        <div className="border-t border-[var(--ink)]/10 p-4 space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <label className={labelClass}>
                              <span className={labelTextClass}>
                                CSS filter tweak
                              </span>
                              <input
                                name="filterCss" maxLength={200} aria-invalid={fieldError?.field === "filterCss"} value={draft.filterCss}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    filterCss: e.target.value,
                                  })
                                }
                                placeholder="none"
                                className={fieldClass}
                              />
                          {fieldError?.field === "filterCss" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                            </label>
                            <label className={labelClass}>
                              <span className={labelTextClass}>Sort order</span>
                              <input
                                type="number"
                                min={0}
                                name="sortOrder" max={10000} aria-invalid={fieldError?.field === "sortOrder"} value={draft.sortOrder}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    sortOrder: e.target.value,
                                  })
                                }
                                className={fieldClass}
                              />
                          {fieldError?.field === "sortOrder" && <span role="alert" className="block text-xs text-red-800">{fieldError.text}</span>}
                            </label>
                            <div className={labelClass}>
                              <span className={labelTextClass}>Slug</span>
                              <div className="min-h-11 border border-[var(--ink)]/10 bg-[var(--stone)]/40 px-3 flex items-center font-mono text-xs text-[var(--ink-soft)]">
                                {selected.slug}
                              </div>
                            </div>
                          </div>

                          {/* Corner sprite moved here */}
                          <div className="border border-[var(--ink)]/10 p-3 flex gap-3 items-center bg-white">
                            <div className="w-14 h-14 shrink-0 bg-[var(--stone)]/40 border border-[var(--ink)]/10 flex items-center justify-center overflow-hidden">
                              {selected.cornerUrl ? (
                                <img
                                  src={selected.cornerUrl}
                                  alt="Corner sprite preview"
                                  className="w-full h-full object-contain p-1"
                                />
                              ) : (
                                <span className="font-sans-ui text-[10px] text-[var(--ink-soft)]">
                                  None
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-sans-ui text-xs font-medium">
                                Corner sprite (optional)
                              </p>
                              <p className="font-sans-ui text-[11px] text-[var(--ink-soft)]">
                                Square PNG ~1600 px · stored for future corner-detail views.
                              </p>
                              <div className="mt-1.5 flex items-center gap-2">
                                <label className="inline-flex items-center min-h-8 px-2.5 border border-[var(--ink)]/25 bg-white font-sans-ui text-[11px] font-medium cursor-pointer hover:bg-[var(--stone)]">
                                  {busyAsset === "corner"
                                    ? "Uploading…"
                                    : selected.cornerUrl
                                    ? "Replace corner"
                                    : "Upload corner"}
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/avif"
                                    disabled={busyAsset === "corner"}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      e.target.value = "";
                                      void handleAssetUpload("corner", file);
                                    }}
                                    className="sr-only"
                                  />
                                </label>
                                {selected.cornerUrl && (
                                  <button
                                    type="button"
                                    disabled={busyAsset === "corner"}
                                    onClick={() =>
                                      void handleAssetRemove("corner")
                                    }
                                    className="font-sans-ui text-[11px] text-[var(--accent)] hover:underline"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {isDirty ? <span>Save before duplicating</span> : <Link className="underline" href={"/admin/frames/new?duplicate="+encodeURIComponent(selected.id)}>Duplicate moulding</Link>}
                      <button
                        type="button"
                        disabled={deleting || selected.orderItemCount > 0}
                        title={
                          selected.orderItemCount > 0
                            ? "Used by existing orders — set it inactive instead."
                            : undefined
                        }
                        onClick={() => void handleDelete()}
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
                    </div>
                    </fieldset>
                  </form>
                </section>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Edit Family modal */}
      {editingFamily && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-family-title"
        >
          <form
            onSubmit={handleSaveFamily}
            className="w-full max-w-sm border border-[var(--ink)]/20 bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="edit-family-title" className="text-lg font-bold">
                Edit family
              </h2>
              <button
                type="button"
                onClick={() => setEditingFamily(null)}
                className="px-2 py-1 text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                ✕
              </button>
            </div>
            <label className={labelClass}>
              <span className={labelTextClass}>Family name</span>
              <input
                required
                value={familyDraft.name}
                onChange={(e) =>
                  setFamilyDraft({ ...familyDraft, name: e.target.value })
                }
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              <span className={labelTextClass}>Urdu family name</span>
              <input
                dir="rtl"
                lang="ur"
                value={familyDraft.urduName}
                onChange={(e) =>
                  setFamilyDraft({ ...familyDraft, urduName: e.target.value })
                }
                className={`${fieldClass} font-urdu`}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingFamily(null)}
                className="min-h-10 px-4 border border-[var(--ink)]/20 font-sans-ui text-xs hover:bg-[var(--stone)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={familyBusy}
                className="min-h-10 px-4 bg-[var(--ink)] text-[var(--paper)] font-sans-ui text-xs font-medium disabled:opacity-50"
              >
                {familyBusy ? "Saving…" : "Save family"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Default size prices modal */}
      {showDefaultPricesModal && data && (
        <DefaultPricesModal
          sizes={data.sizes}
          onClose={() => setShowDefaultPricesModal(false)}
          onSaved={(updatedData) => {
            setData(updatedData);
            const updatedSelected = updatedData.mouldings.find(
              (m) => m.id === selectedId
            );
            if (updatedSelected) {
              setDraft((prev) =>
                prev
                  ? {
                      ...prev,
                      sizeRules: prev.sizeRules.map((r) => {
                        const fresh = updatedSelected.sizeRules.find(
                          (sr) => sr.sizeId === r.sizeId
                        );
                        return fresh
                          ? {
                              ...r,
                              baseEmptyPricePkr: fresh.baseEmptyPricePkr,
                              baseFramedPricePkr: fresh.baseFramedPricePkr,
                            }
                          : r;
                      }),
                    }
                  : prev
              );
            }
            flash("ok", "Default size prices updated.");
          }}
        />
      )}

      {/* Nano Banana slide-over drawer (edit mode) */}
      {drawerOpen && selected && data && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-label="Clean or regenerate sprites with Nano Banana"
        >
          <div className="h-full w-full max-w-xl bg-white shadow-2xl flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--ink)]/10 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold">
                  Nano Banana · {selected.name}
                </h2>
                <p className="font-sans-ui text-xs text-[var(--ink-soft)]">
                  Replace rail or depth sprites cleanly. Metadata JSON is optional.
                </p>
              </div>
              <button
                type="button"
                disabled={drawerBusy} onClick={() => setDrawerOpen(false)}
                className="px-2 py-1 text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                ✕
              </button>
            </div>
            {notice?.tone === "error" && <p role="alert" className="p-3 text-red-800">{notice.text}</p>}
            <div className="flex-1 overflow-y-auto p-5">
              <NanoBananaPipeline
                mode="edit"
                families={data.families}
                mouldings={data.mouldings}
                editingId={selected?.id}
                lockedFamily={selectedFamily}
                railAsset={drawerRail}
                depthAsset={drawerDepth}
                onRailChange={setDrawerRail}
                onDepthChange={setDrawerDepth}
                onExtractAccentHex={(hex) =>
                  setDraft((prev) => (prev ? { ...prev, accentHex: hex } : prev))
                }
                onApplyMetadata={handleDrawerMetadata}
                keepOriginalBg={drawerKeepBg}
                onKeepOriginalBgChange={setDrawerKeepBg}
              />
            </div>
            <div className="border-t border-[var(--ink)]/10 px-5 py-3 flex items-center justify-end gap-2 bg-[var(--paper)]">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-h-10 px-4 border border-[var(--ink)]/20 bg-white font-sans-ui text-xs hover:bg-[var(--stone)]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={drawerBusy || (!drawerRail && !drawerDepth)}
                onClick={() => void handleApplyDrawerSprites()}
                className="min-h-10 px-4 bg-[var(--ink)] text-[var(--paper)] font-sans-ui text-xs font-medium disabled:opacity-40"
              >
                {drawerBusy
                  ? "Uploading…"
                  : "Upload attached sprites"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
