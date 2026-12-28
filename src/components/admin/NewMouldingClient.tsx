"use client";

import { finishBackground } from "@/lib/finish-background";
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import AdminShell from "@/components/admin/AdminShell";
import FrameCanvas from "@/components/FrameCanvas";
import FamilySelector from "@/components/admin/FamilySelector";
import NanoBananaPipeline, {
  type SpriteAssetState,
} from "@/components/admin/NanoBananaPipeline";
import { SAMPLE_ARTWORKS, type FrameSkin, type FrameSizeSpec } from "@/lib/frames";
import type { AdminFamily, AdminFramesData } from "@/lib/admin-client-types";
import type { MouldingMetadata } from "@/lib/prompt-templates";

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const fieldClass =
  "w-full min-h-11 border border-[var(--ink)]/20 px-3 py-2 font-sans-ui text-sm bg-white focus:outline-none focus:border-[var(--ink)]";
const labelClass = "block font-sans-ui text-xs space-y-1.5";
const labelTextClass = "font-medium text-[var(--ink)]";

const PREVIEW_SIZE_CODES = ["5x7", "A4", "A3"];

export default function NewMouldingClient() {
  const [data, setData] = useState<AdminFramesData | null>(null);
  const [copySource,setCopySource] = useState("");
  const [draftStatus,setDraftStatus] = useState("");
  const draftKey = useRef("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [nameUrdu, setNameUrdu] = useState("");
  const [finishTag, setFinishTag] = useState("");
  const [sku, setSku] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [familyId, setFamilyId] = useState("");
  const [newFamilyName, setNewFamilyName] = useState("");
  const [newFamilyUrdu, setNewFamilyUrdu] = useState("");
  const [faceWidthMm, setFaceWidthMm] = useState("44");
  const [rabbetDepthMm, setRabbetDepthMm] = useState("18");
  const [profileDepthMm, setProfileDepthMm] = useState("");
  const [secondaryAccentHex, setSecondaryAccentHex] = useState("");
  const [accentHex, setAccentHex] = useState("#7b5a34");
  const [inheritedSizeRules, setInheritedSizeRules] = useState<
    Array<{ sizeId: string; isAvailable: boolean; isInStock: boolean; emptyPricePkr?:number|null; framedPricePkr?:number|null }>
  >([]);
  const [matchedBadge, setMatchedBadge] = useState<{
    tone: "existing" | "new";
    text: string;
  } | null>(null);

  const [railAsset, setRailAsset] = useState<SpriteAssetState | null>(null);
  const [depthAsset, setDepthAsset] = useState<SpriteAssetState | null>(null);
  const [keepOriginalBg, setKeepOriginalBg] = useState(false);

  // Preview micro-toggles
  const [previewMode, setPreviewMode] = useState<"empty" | "framed">("framed");
  const [previewSizeCode, setPreviewSizeCode] = useState("A4");
  const [showSheenDepth, setShowSheenDepth] = useState(true);
  const [cornerZoom, setCornerZoom] = useState(false);

  const [step,setStep] = useState(0);
  const steps = ["Family","Assets","Details","Review"];
  const detailsForm = useRef<HTMLFormElement>(null);
  const [creating, setCreating] = useState(false);
  const [createStage, setCreateStage] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const railUrlRef = useRef<string | null>(null);
  const depthUrlRef = useRef<string | null>(null);

  useEffect(() => {
    railUrlRef.current = railAsset?.url ?? null;
  }, [railAsset]);

  useEffect(() => {
    depthUrlRef.current = depthAsset?.url ?? null;
  }, [depthAsset]);

  useEffect(() => {
    return () => {
      if (railUrlRef.current) URL.revokeObjectURL(railUrlRef.current);
      if (depthUrlRef.current) URL.revokeObjectURL(depthUrlRef.current);
    };
  }, []);

  const applyFamilyInheritance = (
    targetFamilyId: string,
    framesData: AdminFramesData
  ) => {
    if (!targetFamilyId) {
      setInheritedSizeRules([]);
      return;
    }
    const sibling = framesData.mouldings.find(
      (m) => m.familyId === targetFamilyId
    );
    if (sibling) {
      setFaceWidthMm(String(sibling.faceWidthMm));
      setRabbetDepthMm(String(sibling.rabbetDepthMm));
      setProfileDepthMm(
        sibling.profileDepthMm != null ? String(sibling.profileDepthMm) : ""
      );
      setInheritedSizeRules(
        sibling.sizeRules.map((r) => ({
          sizeId: r.sizeId,
          isAvailable: r.isAvailable,
          isInStock: r.isInStock,
        }))
      );
    }
  };

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch("/api/admin/frames", { cache: "no-store" });
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          data?: AdminFramesData;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !body.ok || !body.data) {
          setLoadError(body.error || "Could not load frame library.");
          setLoading(false);
          return;
        }
        setData(body.data);
        const wantedFamilyId = new URLSearchParams(window.location.search).get(
          "familyId"
        );
        if (
          wantedFamilyId &&
          body.data.families.some((f) => f.id === wantedFamilyId)
        ) {
          setFamilyId(wantedFamilyId);
          applyFamilyInheritance(wantedFamilyId, body.data);
        } else if (body.data.families[0]) {
          setFamilyId(body.data.families[0].id);
          applyFamilyInheritance(body.data.families[0].id, body.data);
        }
        const copyId = new URLSearchParams(window.location.search).get("duplicate");
        const source = body.data.mouldings.find(m=>m.id===copyId);
        if (copyId && !source) {
          setData(null);
          setLoadError("The source moulding is no longer available.");
          setLoading(false);
          return;
        }
        if (source) {
          setCopySource(source.name);
          setFamilyId(source.familyId);
          setName(source.name+" (copy)");
          setNameUrdu(source.nameUrdu || "");
          setFinishTag(source.finishTag);
          setSubtitle(source.subtitle);
          setAccentHex(source.accentHex);
          setSecondaryAccentHex(source.secondaryAccentHex ?? "");
          setFaceWidthMm(String(source.faceWidthMm));
          setRabbetDepthMm(String(source.rabbetDepthMm));
          setProfileDepthMm(String(source.profileDepthMm ?? ""));
          setInheritedSizeRules(source.sizeRules.map(({sizeId,isAvailable,isInStock,emptyPricePkr,framedPricePkr})=>
            ({sizeId,isAvailable,isInStock,emptyPricePkr,framedPricePkr})));
        }
        draftKey.current = "baaqi:new-frame:v1:"+window.location.search;
        try {
          const raw = sessionStorage.getItem(draftKey.current);
          if (raw) {
            const saved = JSON.parse(raw);
            const family = body.data.families.find(f=>f.id===saved.familyId);
            if (family || saved.familyId==="") {
              setFamilyId(saved.familyId);
              if (!family) setInheritedSizeRules([]);
              else if (family.id!==source?.familyId) applyFamilyInheritance(family.id,body.data);
            }
            if (typeof saved.name === "string") setName(saved.name);
            if (typeof saved.nameUrdu === "string") setNameUrdu(saved.nameUrdu);
            if (typeof saved.finishTag === "string") setFinishTag(saved.finishTag);
            if (typeof saved.sku === "string") setSku(saved.sku);
            if (typeof saved.subtitle === "string") setSubtitle(saved.subtitle);
            if (typeof saved.newFamilyName === "string") setNewFamilyName(saved.newFamilyName);
            if (typeof saved.newFamilyUrdu === "string") setNewFamilyUrdu(saved.newFamilyUrdu);
            if (typeof saved.faceWidthMm === "string") setFaceWidthMm(saved.faceWidthMm);
            if (typeof saved.rabbetDepthMm === "string") setRabbetDepthMm(saved.rabbetDepthMm);
            if (typeof saved.profileDepthMm === "string") setProfileDepthMm(saved.profileDepthMm);
            if (typeof saved.secondaryAccentHex === "string") setSecondaryAccentHex(saved.secondaryAccentHex);
            if (typeof saved.accentHex === "string") setAccentHex(saved.accentHex);
            setDraftStatus("Restored draft details. Reattach any images before creating.");
          }
        } catch { setDraftStatus("Draft recovery unavailable in this browser."); }
        setLoading(false);
      } catch {
        if (!cancelled) {
          setLoadError("Network error while loading frame library.");
          setLoading(false);
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(()=>{
    if (!data || loading || !draftKey.current) return;
    try {
      sessionStorage.setItem(draftKey.current,JSON.stringify({familyId,name,nameUrdu,finishTag,sku,subtitle,newFamilyName,newFamilyUrdu,faceWidthMm,rabbetDepthMm,profileDepthMm,secondaryAccentHex,accentHex}));
    } catch {
      // Storage can be disabled in private browsing.
      const timer = window.setTimeout(()=>setDraftStatus("Draft saving unavailable in this browser."),0);
      return ()=>window.clearTimeout(timer);
    }
  },[data,loading,familyId,name,nameUrdu,finishTag,sku,subtitle,newFamilyName,newFamilyUrdu,faceWidthMm,rabbetDepthMm,profileDepthMm,secondaryAccentHex,accentHex]);

  const handleSelectFamily = (nextId: string) => {
    setFamilyId(nextId);
    setMatchedBadge(null);
    if (nextId && data) {
      setNewFamilyName("");
      setNewFamilyUrdu("");
      applyFamilyInheritance(nextId, data);
    } else {
      setInheritedSizeRules([]);
    }
  };

  const handleApplyMetadata = (
    md: MouldingMetadata,
    meta: { ignored: string[]; matchedFamily: AdminFamily | null }
  ) => {
    if (md.secondaryAccentHex !== undefined) setSecondaryAccentHex(md.secondaryAccentHex ?? "");
    if (md.accentHex) setAccentHex(md.accentHex);
    if (md.name) setName(md.name);
    if (md.nameUrdu) setNameUrdu(md.nameUrdu);
    if (md.finishTag) setFinishTag(md.finishTag);
    if (md.subtitle) setSubtitle(md.subtitle);
    if (md.sku) setSku(md.sku);
    if (md.faceWidthMm) setFaceWidthMm(String(md.faceWidthMm));
    if (md.profileDepthMm) setProfileDepthMm(String(md.profileDepthMm));

    // If an existing family is already selected (locked), never let JSON overwrite it.
    if (familyId) {
      setMatchedBadge({
        tone: "existing",
        text: `Family locked: ${selectedFamily?.name ?? "selected family"}`,
      });
      return;
    }

    if (meta.matchedFamily) {
      setFamilyId(meta.matchedFamily.id);
      setNewFamilyName("");
      setNewFamilyUrdu("");
      if (data) applyFamilyInheritance(meta.matchedFamily.id, data);
      setMatchedBadge({
        tone: "existing",
        text: `Matched existing family: ${meta.matchedFamily.name}`,
      });
    } else if (md.familyName) {
      setNewFamilyName(md.familyName);
      if (md.familyNameUrdu) setNewFamilyUrdu(md.familyNameUrdu);
      setInheritedSizeRules([]);
      setMatchedBadge({
        tone: "new",
        text: `Will create new family: ${md.familyName}`,
      });
    }
  };

  const selectedFamily = familyId ? data?.families.find(f=>f.id===familyId) ?? null : null;

  const previewFamilyLabel = selectedFamily
    ? `${selectedFamily.name}${selectedFamily.urduName ? ` · ${selectedFamily.urduName}` : ""}`
    : newFamilyName.trim()
    ? `${newFamilyName.trim()}${newFamilyUrdu.trim() ? ` · ${newFamilyUrdu.trim()}` : ""}`
    : "Select or create family";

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

  const previewSkin = useMemo<FrameSkin | null>(() => {
    if (!railAsset) return null;
    const parsedFace = Number.parseInt(faceWidthMm, 10);
    const parsedRabbet = Number.parseInt(rabbetDepthMm, 10);
    const parsedDepth = profileDepthMm.trim()
      ? Number.parseInt(profileDepthMm, 10)
      : undefined;
    return {
      id: "preview-new",
      slug: "preview-new",
      familyId: selectedFamily?.slug ?? "new",
      familyName: selectedFamily?.name ?? (newFamilyName || "New Family"),
      name: name || "New Moulding",
      subtitle: subtitle,
      finishTag: finishTag || "Preview",
      renderMode: "miter_rail",
      railUrl: railAsset.url,
      depthUrl: depthAsset?.url ?? undefined,
      filterCss: "none",
      faceWidthMm: Number.isFinite(parsedFace) ? parsedFace : 44,
      rabbetDepthMm: Number.isFinite(parsedRabbet) ? parsedRabbet : 18,
      profileDepthMm:
        parsedDepth && Number.isFinite(parsedDepth) ? parsedDepth : undefined,
      secondaryAccentHex,
      accentHex: HEX_RE.test(accentHex) ? accentHex : "#7b5a34",
    };
  }, [
    railAsset,
    depthAsset,
    faceWidthMm,
    rabbetDepthMm,
    profileDepthMm,
    secondaryAccentHex,
    accentHex,
    selectedFamily,
    newFamilyName,
    name,
    subtitle,
    finishTag,
  ]);

  const goTo = (next:number)=>{
    if (next===3 && !detailsForm.current?.checkValidity()) {
      setStep(2);
      requestAnimationFrame(()=>detailsForm.current?.reportValidity());
      document.getElementById("creation-steps")?.scrollIntoView({block:"start"});
      return;
    }
    setStep(next);
    setCreateError(null);
    document.getElementById("creation-steps")?.scrollIntoView({block:"start"});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step!==3) { goTo(3); return; }
    setCreateError(null);
    const parsedFace = Number.parseInt(faceWidthMm, 10);
    const parsedRabbet = Number.parseInt(rabbetDepthMm, 10);
    const parsedDepth = profileDepthMm.trim()
      ? Number.parseInt(profileDepthMm, 10)
      : null;

    if (!name.trim() || !finishTag.trim()) {
      setCreateError("Moulding name and finish / colour name are required.");
      return;
    }
    if (!familyId && !newFamilyName.trim()) {
      setCreateError("Select an existing family or enter a new family name.");
      return;
    }
    if (!Number.isFinite(parsedFace) || !Number.isFinite(parsedRabbet)) {
      setCreateError("Face width and rabbet depth must be whole millimetres.");
      return;
    }
    if (profileDepthMm.trim() && (!Number.isFinite(parsedDepth) || (parsedDepth ?? 0) < 1)) {
      setCreateError("Profile depth must be a positive whole number or left blank.");
      return;
    }
    if (secondaryAccentHex.trim() && !HEX_RE.test(secondaryAccentHex.trim())) {
      setCreateError("Enter a second colour like #B88C42 or leave it blank.");
      return;
    }
    if (!HEX_RE.test(accentHex.trim())) {
      setCreateError("Accent colour must be a valid hex like #7b5a34.");
      return;
    }

    setCreating(true);
    setCreateStage("Creating moulding…");

    const fetchWithTimeout = async (
      input: RequestInfo | URL,
      init: RequestInit,
      timeoutMs = 30_000
    ) => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(input, { ...init, signal: controller.signal });
      } finally {
        window.clearTimeout(timer);
      }
    };

    try {
      const previousIds = new Set((data?.mouldings ?? []).map((m) => m.id));
      const res = await fetchWithTimeout("/api/admin/frames", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          nameUrdu: nameUrdu.trim() || undefined,
          familyId: familyId || undefined,
          newFamilyName: familyId ? undefined : newFamilyName.trim(),
          newFamilyUrdu: familyId ? undefined : newFamilyUrdu.trim() || undefined,
          finishTag: finishTag.trim(),
          subtitle: subtitle.trim() || undefined,
          sku: sku.trim() || undefined,
          renderMode: "MITER_RAIL",
          ...(copySource ? {isActive:false} : {}),
          faceWidthMm: parsedFace,
          rabbetDepthMm: parsedRabbet,
          profileDepthMm: parsedDepth,
          accentHex: accentHex.trim(),
          secondaryAccentHex: secondaryAccentHex.trim() || null,
          sizeRules:
            inheritedSizeRules.length > 0 ? inheritedSizeRules : undefined,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: AdminFramesData;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.data) {
        setCreateError(
          body.error || `Could not create the moulding (HTTP ${res.status}).`
        );
        setCreating(false);
        setCreateStage("");
        return;
      }

      try { sessionStorage.removeItem(draftKey.current); } catch { /* Storage unavailable */ }
      draftKey.current = "";
      const created =
        body.data.mouldings.find((m) => !previousIds.has(m.id)) ?? null;
      const failedSprites: string[] = [];

      if (created) {
        const upload = async (kind: "rail" | "depth", file: File) => {
          setCreateStage(`Uploading ${kind} sprite…`);
          const form = new FormData();
          form.append("file", file);
          const r = await fetchWithTimeout(
            `/api/admin/frames/${created.id}/assets/${kind}`,
            { method: "POST", body: form },
            45_000
          );
          const b = (await r.json().catch(() => ({}))) as { ok?: boolean };
          if (!r.ok || !b.ok) failedSprites.push(kind);
        };
        try {
          if (railAsset) await upload("rail", railAsset.file);
          if (depthAsset) await upload("depth", depthAsset.file);
        } catch {
          failedSprites.push("sprite");
        }
      }

      // Always navigate to the created moulding on /admin/frames to avoid duplicate SKUs
      setCreateStage("Opening moulding…");
      const params = new URLSearchParams();
      if (created?.id) params.set("moulding", created.id);
      if (failedSprites.length > 0) {
        params.set("warning", `sprite_failed:${failedSprites.join(",")}`);
      } else {
        params.set("created", "1");
      }
      // Force a full navigation so the newly created moulding & revalidated
      // catalog always load cleanly (avoids stuck soft-navigation / bfcache).
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Reload the catalogue after asset uploads.
      window.location.assign(`/admin/frames?${params.toString()}`);
    } catch (err) {
      console.error("Create moulding failed:", err);
      const isAbort =
        err instanceof DOMException && err.name === "AbortError";
      setCreateError(
        isAbort
          ? "Request timed out while saving. Check your database connection or dev server logs and try again."
          : "Network error while creating the moulding."
      );
      setCreating(false);
      setCreateStage("");
    }
  };

  return (
    <AdminShell
      heading={copySource ? "Duplicate moulding" : "New moulding"}
      description="Prepare sprites with Nano Banana, pick a carving family, and inspect the live Studio preview before saving."
      actions={
        <Link
          href="/admin/frames"
          className="inline-flex min-h-11 items-center border border-[var(--ink)]/20 bg-white px-4 font-sans-ui text-xs font-medium hover:bg-[var(--stone)]"
        >
          ← Back to Mouldings
        </Link>
      }
    >
      <div className="flex items-center">
        <Link
          href="/admin/frames"
          className="font-sans-ui text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] underline underline-offset-4"
        >
          ← Back to Mouldings
        </Link>
      </div>

      {loadError && (
        <p
          role="alert"
          className="border border-[var(--accent)]/25 bg-[var(--accent)]/5 px-4 py-3 font-sans-ui text-sm text-[var(--accent)]"
        >
          {loadError}
        </p>
      )}

      {loading && !data && (
        <p className="font-sans-ui text-sm text-[var(--ink-soft)]">
          Loading frame families…
        </p>
      )}

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left column: Nano Banana + Form */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5">
            {/* Live storefront header check chip */}
            <div className="border border-[var(--ink)]/15 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2 min-w-0">
                <span className="font-sans-ui text-[10px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">
                  Storefront header
                </span>
                <span className="font-sans-ui text-sm font-semibold text-[var(--ink)]">
                  {name.trim() || "Moulding Name"}
                  {nameUrdu.trim() && (
                    <span dir="rtl" lang="ur" className="font-urdu font-normal text-[var(--accent)]">
                      {" "}
                      · {nameUrdu.trim()}
                    </span>
                  )}
                </span>
              </div>
              <span className="font-sans-ui text-xs text-[var(--ink-soft)]">
                Family:{" "}
                <strong className="font-medium text-[var(--ink)]">
                  {previewFamilyLabel}
                </strong>
              </span>
            </div>

            <div className="bg-white border border-black/10 p-4 space-y-2">
              {copySource && <p>Copy of <strong>{copySource}</strong> · Created hidden. Size rules and price overrides follow the original family. Add a new SKU and upload separate images.</p>}
              <p role="status">{draftStatus || "Details save in this tab until it closes. Images are not saved."}</p>
              <button className="underline" disabled={creating} onClick={()=>{
                if(!window.confirm("Discard this draft and restart?")) return;
                try { sessionStorage.removeItem(draftKey.current); } catch { /* Storage unavailable */ }
                window.location.reload();
              }}>Start over</button>
            </div>
            <nav id="creation-steps" aria-label="Creation steps" className="scroll-mt-20 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {steps.map((label,i)=><button key={label} disabled={creating} aria-current={step===i?"step":undefined} onClick={()=>goTo(i)}
                className="min-h-11 border border-black/15 bg-white aria-[current=step]:bg-[#25372f] aria-[current=step]:text-white">{i+1} · {label}</button>)}
            </nav>
            <div hidden={step!==0}>
            {/* Step 1: Pick or create family FIRST so Nano Banana knows whether to lock it */}
            <div className="border border-[var(--ink)]/15 bg-white p-5 space-y-3">
              <div>
                <h2 className="font-sans-ui text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
                  Step 1 · Choose or create a carving family
                </h2>
                <p className="font-sans-ui text-[11px] text-[var(--ink-soft)] mt-0.5">
                  Pick an existing family to lock it (the AI will only generate finish details), or choose <strong>+ Create new family</strong> so the AI suggests a new family name &amp; Urdu.
                </p>
              </div>
              <FamilySelector
                families={data.families}
                mouldings={data.mouldings}
                selectedFamilyId={familyId}
                onSelectFamily={handleSelectFamily}
                allowCreate
                newFamilyName={newFamilyName}
                newFamilyUrdu={newFamilyUrdu}
                onNewFamilyNameChange={setNewFamilyName}
                onNewFamilyUrduChange={setNewFamilyUrdu}
                matchedBadge={matchedBadge}
              />
            </div>

            </div>
            <div hidden={step!==1}>
            <NanoBananaPipeline
              mode="create"
              families={data.families}
              mouldings={data.mouldings}
              lockedFamily={selectedFamily}
              railAsset={railAsset}
              depthAsset={depthAsset}
              onRailChange={setRailAsset}
              onDepthChange={setDepthAsset}
              onExtractAccentHex={(hex) => setAccentHex(hex)}
              onApplyMetadata={handleApplyMetadata}
              keepOriginalBg={keepOriginalBg}
              onKeepOriginalBgChange={setKeepOriginalBg}
            />

            </div>
            <form hidden={step<2} ref={detailsForm}
              onSubmit={handleSubmit}
              className="border border-[var(--ink)]/15 bg-white p-5 space-y-5"
            >
              {createError && (
                <p
                  role="alert"
                  className="border border-[var(--accent)]/25 bg-[var(--accent)]/5 px-3 py-2 font-sans-ui text-xs text-[var(--accent)]"
                >
                  {createError}
                </p>
              )}

              <div hidden={step!==2} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                <label className={labelClass}>
                  <span className={labelTextClass}>Moulding name</span>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Woven Gold Tile"
                    className={fieldClass}
                  />
                </label>
                <label className={labelClass}>
                  <span className={labelTextClass}>Urdu name</span>
                  <input
                    dir="rtl"
                    lang="ur"
                    value={nameUrdu}
                    onChange={(e) => setNameUrdu(e.target.value)}
                    placeholder="بُناوٹ سونہری ٹائل"
                    className={`${fieldClass} font-urdu`}
                  />
                </label>
                <label className={labelClass}>
                  <span className={labelTextClass}>Finish / colour name</span>
                  <input
                    required
                    value={finishTag}
                    onChange={(e) => setFinishTag(e.target.value)}
                    placeholder="Woven Gold"
                    className={fieldClass}
                  />
                </label>
                <label className={labelClass}>
                  <span className={labelTextClass}>SKU (internal)</span>
                  <input
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="ZZ26A-GL"
                    className={fieldClass}
                  />
                </label>
                <label className={labelClass}>
                  <span className={labelTextClass}>Face width (mm)</span>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    required
                    value={faceWidthMm}
                    onChange={(e) => setFaceWidthMm(e.target.value)}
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
                    value={rabbetDepthMm}
                    onChange={(e) => setRabbetDepthMm(e.target.value)}
                    className={fieldClass}
                  />
                </label>
                <label className={labelClass}>
                  <span className={labelTextClass}>
                    Profile depth / thickness (mm)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={profileDepthMm}
                    onChange={(e) => setProfileDepthMm(e.target.value)}
                    placeholder="Optional (e.g. 28)"
                    className={fieldClass}
                  />
                </label>
                <label className={labelClass}>
                  <span className={labelTextClass}>Accent colour (hex)</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Accent colour picker"
                      value={HEX_RE.test(accentHex) ? accentHex : "#7b5a34"}
                      onChange={(e) => setAccentHex(e.target.value)}
                      className="h-11 w-12 border border-[var(--ink)]/20 bg-white p-1"
                    />
                    <input
                      value={accentHex}
                      onChange={(e) => setAccentHex(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                </label>
                <label className={labelClass}>
                  <span className={labelTextClass}>Second colour (optional)</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Second colour picker"
                      value={HEX_RE.test(secondaryAccentHex) ? secondaryAccentHex : "#7b5a34"}
                      onChange={(e) => setSecondaryAccentHex(e.target.value)}
                      className="h-11 w-12 border border-[var(--ink)]/20 bg-white p-1"
                    />
                    <input
                      value={secondaryAccentHex}
                      placeholder="Blank for one colour"
                      onChange={(e) => setSecondaryAccentHex(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                </label>
                <label className={`${labelClass} sm:col-span-2 xl:col-span-3`}>
                  <span className={labelTextClass}>Subtitle / description</span>
                  <input
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Hand-finished woven texture in warm antique gold…"
                    className={fieldClass}
                  />
                </label>
              </div>

              {step===3 && <div className="space-y-3">
                <h2 className="font-bold text-xl">Review moulding</h2>
                {[
                  ["Family",selectedFamily?.name || newFamilyName || "Choose a family",0],
                  ["Rail",railAsset ? "Ready" : "Missing · required for Studio",1],
                  ["Depth map",depthAsset ? "Ready" : "Not supplied",1],
                  ["Name",name || "Required",2],
                  ["Finish",finishTag || "Required",2],
                  ["Face / rabbet",faceWidthMm+" / "+rabbetDepthMm+" mm",2]
                ].map(([label,value,index])=><div key={label} className="flex flex-wrap items-center gap-3 border-b border-black/10 pb-2">
                  <strong>{label}</strong><span>{value}</span><button type="button" disabled={creating} className="ml-auto underline min-h-10" onClick={()=>goTo(Number(index))}>Edit</button>
                </div>)}
                <p>Review size availability and pricing in the editor after creation.</p>
              </div>}
              {inheritedSizeRules.length > 0 && (
                <p className="font-sans-ui text-[11px] text-[var(--ink-soft)]">
                  Face width, rabbet depth, and default size availability were pre-filled from an existing sibling in{" "}
                  <strong className="text-[var(--ink)]">{selectedFamily?.name}</strong>.
                </p>
              )}

              <div hidden={step!==3} className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  hidden={step!==3}
                  disabled={creating}
                  className="min-h-11 px-5 bg-[var(--ink)] text-[var(--paper)] font-sans-ui text-sm font-medium hover:opacity-90 disabled:opacity-50"
                >
                  {creating
                    ? createStage || "Creating…"
                    : railAsset || depthAsset
                    ? "Create moulding & upload sprites"
                    : "Create moulding"}
                </button>
                <Link
                  href="/admin/frames"
                  className="inline-flex min-h-11 items-center px-4 border border-[var(--ink)]/20 font-sans-ui text-sm hover:bg-[var(--stone)]"
                >
                  Cancel
                </Link>
                {createError && (
                  <p
                    role="alert"
                    className="w-full font-sans-ui text-xs text-[var(--accent)]"
                  >
                    {createError}
                  </p>
                )}
              </div>
            </form>
            <div className="flex justify-between gap-3">
              <button disabled={step===0 || creating} className="min-h-11 px-4 border border-black/15 disabled:opacity-40" onClick={()=>goTo(step-1)}>Back</button>
              {step<3 && <button className="min-h-11 px-4 bg-[#25372f] text-white" onClick={()=>goTo(step+1)}>Continue to {steps[step+1]} →</button>}
            </div>
          </div>

          {/* Right column: Sticky Live Studio Preview */}
          <aside className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 space-y-3">
            <div className="border border-[var(--ink)]/15 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans-ui text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink)]">
                  Live Studio preview
                </h2>
                <span className="font-sans-ui text-[10px] text-[var(--ink-soft)]">
                  {previewSkin ? "Pre-save" : "Waiting for rail"}
                </span>
              </div>

              <div className="relative w-full h-[320px] xl:h-[360px] bg-[var(--stone)]/70 border border-[var(--ink)]/10 overflow-hidden">
                {previewSkin && activePreviewSize ? (
                  <FrameCanvas
                    skin={previewSkin}
                    size={activePreviewSize}
                    orientation="portrait"
                    mode={previewMode}
                    artworkSrc={
                      previewMode === "framed" ? SAMPLE_ARTWORKS[0].src : null
                    }
                    showDepthLight={showSheenDepth}
                    showGlassSheen={showSheenDepth}
                    cornerZoom={cornerZoom}
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center gap-2 px-6 font-sans-ui text-xs text-[var(--ink-soft)]">
                    <span
                      aria-hidden="true"
                      className="h-10 w-10 rounded-full border border-black/15"
                      style={{
                        background: finishBackground({ accentHex, secondaryAccentHex }),
                      }}
                    />
                    <p className="font-medium text-[var(--ink)]">
                      Attach a rail sprite to preview
                    </p>
                    <p className="max-w-[26ch]">
                      Inspect miters, tiling, and depth relief right here before clicking Create.
                    </p>
                  </div>
                )}
              </div>

              {/* Micro-toggles */}
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap gap-1.5 font-sans-ui text-[11px]">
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
                  <span className="mx-1 border-r border-[var(--ink)]/15" />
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
                </div>
                <div className="flex flex-wrap gap-1.5 font-sans-ui text-[11px]">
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
            </div>
          </aside>
        </div>
      )}
    </AdminShell>
  );
}
