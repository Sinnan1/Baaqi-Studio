"use client";

import React, { useCallback, useEffect, useState } from "react";
import AdminShell from "@/components/admin/AdminShell";
import type { AdminMediaDTO, AdminSampleDTO } from "@/lib/admin-client-types";

const fieldClass =
  "w-full min-h-11 border border-[var(--ink)]/20 px-3 py-2 font-sans-ui text-sm bg-white focus:outline-none focus:border-[var(--ink)]";
const labelClass = "block font-sans-ui text-xs space-y-1.5";

function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0 KB";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const MEDIA_KIND_LABELS: Record<string, string> = {
  FRAME_RAIL: "Frame rail",
  FRAME_DEPTH: "Frame depth",
  FRAME_CORNER: "Frame corner",
  SAMPLE_ARTWORK: "Sample artwork",
  CUSTOMER_UPLOAD: "Customer upload",
  PAYMENT_PROOF: "Payment proof",
};

async function fetchMediaBundle(): Promise<{
  samples?: AdminSampleDTO[];
  media?: AdminMediaDTO[];
  error?: string;
}> {
  try {
    const [samplesRes, mediaRes] = await Promise.all([
      fetch("/api/admin/samples", { cache: "no-store" }),
      fetch("/api/admin/media", { cache: "no-store" }),
    ]);
    const samplesBody = (await samplesRes.json().catch(() => ({}))) as {
      ok?: boolean;
      samples?: AdminSampleDTO[];
      error?: string;
    };
    const mediaBody = (await mediaRes.json().catch(() => ({}))) as {
      ok?: boolean;
      media?: AdminMediaDTO[];
      error?: string;
    };
    if (!samplesRes.ok || !samplesBody.ok || !samplesBody.samples) {
      return { error: samplesBody.error || "Could not load samples." };
    }
    if (!mediaRes.ok || !mediaBody.ok || !mediaBody.media) {
      return { error: mediaBody.error || "Could not load media library." };
    }
    return { samples: samplesBody.samples, media: mediaBody.media };
  } catch {
    return { error: "Network error while loading media." };
  }
}

export default function AdminMediaPage() {
  const [samples, setSamples] = useState<AdminSampleDTO[]>([]);
  const [media, setMedia] = useState<AdminMediaDTO[]>([]);
  const [query,setQuery] = useState("");
  const [kind,setKind] = useState("");
  const [grid,setGrid] = useState(true);
  const [preview,setPreview] = useState<AdminMediaDTO | null>(null);
  const [zoom,setZoom] = useState(false);
  const viewer = React.useRef<HTMLDialogElement>(null);
  const visible = media.filter(asset=>(!kind || asset.kind===kind) && asset.key.toLowerCase().includes(query.trim().toLowerCase()));
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busySampleId, setBusySampleId] = useState<string | null>(null);
  const [busyMediaId, setBusyMediaId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [sampleDraft, setSampleDraft] = useState({
    label: "",
    alt: "",
    slug: "",
    file: null as File | null,
  });
  const [fileInputKey, setFileInputKey] = useState(0);

  const flash = useCallback((tone: "ok" | "error", text: string) => {
    setNotice({ tone, text });
  }, []);

  const loadAll = useCallback(async () => {
    const result = await fetchMediaBundle();
    if (result.error || !result.samples || !result.media) {
      setPageError(result.error || "Could not load media.");
      setLoading(false);
      return;
    }
    setSamples(result.samples);
    setMedia(result.media);
    setPageError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const result = await fetchMediaBundle();
      if (cancelled) return;
      if (result.error || !result.samples || !result.media) {
        setPageError(result.error || "Could not load media.");
        setLoading(false);
        return;
      }
      setSamples(result.samples);
      setMedia(result.media);
      setLoading(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUploadSample = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sampleDraft.file) {
      flash("error", "Choose a sample image to upload.");
      return;
    }
    if (!sampleDraft.label.trim()) {
      flash("error", "Give the sample a label.");
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("image", sampleDraft.file);
      form.append("label", sampleDraft.label.trim());
      if (sampleDraft.alt.trim()) form.append("alt", sampleDraft.alt.trim());
      if (sampleDraft.slug.trim()) form.append("slug", sampleDraft.slug.trim());
      const res = await fetch("/api/admin/samples", {
        method: "POST",
        body: form,
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        samples?: AdminSampleDTO[];
        error?: string;
      };
      if (!res.ok || !body.ok || !body.samples) {
        flash("error", body.error || "Could not upload the sample.");
        return;
      }
      setSamples(body.samples);
      setSampleDraft({ label: "", alt: "", slug: "", file: null });
      setFileInputKey((k) => k + 1);
      flash("ok", "Sample artwork uploaded and published to the Studio.");
      const mediaRes = await fetch("/api/admin/media", { cache: "no-store" });
      const mediaBody = (await mediaRes.json().catch(() => ({}))) as {
        ok?: boolean;
        media?: AdminMediaDTO[];
      };
      if (mediaBody.ok && mediaBody.media) setMedia(mediaBody.media);
    } catch {
      flash("error", "Network error while uploading the sample.");
    } finally {
      setUploading(false);
    }
  };

  const handleUpdateSample = async (
    id: string,
    patch: Partial<
      Pick<AdminSampleDTO, "label" | "alt" | "slug" | "sortOrder" | "isActive">
    >
  ) => {
    setBusySampleId(id);
    try {
      const res = await fetch(`/api/admin/samples/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        samples?: AdminSampleDTO[];
        error?: string;
      };
      if (!res.ok || !body.ok || !body.samples) {
        flash("error", body.error || "Could not update the sample.");
        return;
      }
      setSamples(body.samples);
      flash("ok", "Sample updated.");
    } catch {
      flash("error", "Network error while updating the sample.");
    } finally {
      setBusySampleId(null);
    }
  };

  const handleDeleteSample = async (sample: AdminSampleDTO) => {
    const confirmed = window.confirm(
      `Delete sample “${sample.label}”? The image will be removed from the Studio.`
    );
    if (!confirmed) return;
    setBusySampleId(sample.id);
    try {
      const res = await fetch(`/api/admin/samples/${sample.id}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        samples?: AdminSampleDTO[];
        error?: string;
      };
      if (!res.ok || !body.ok || !body.samples) {
        flash("error", body.error || "Could not delete the sample.");
        return;
      }
      setSamples(body.samples);
      flash("ok", `Deleted sample ${sample.label}.`);
      const mediaRes = await fetch("/api/admin/media", { cache: "no-store" });
      const mediaBody = (await mediaRes.json().catch(() => ({}))) as {
        ok?: boolean;
        media?: AdminMediaDTO[];
      };
      if (mediaBody.ok && mediaBody.media) setMedia(mediaBody.media);
    } catch {
      flash("error", "Network error while deleting the sample.");
    } finally {
      setBusySampleId(null);
    }
  };

  const handleDeleteMedia = async (asset: AdminMediaDTO) => {
    const confirmed = window.confirm(
      `Permanently delete ${asset.key} from storage? This cannot be undone.`
    );
    if (!confirmed) return;
    setBusyMediaId(asset.id);
    try {
      const res = await fetch(`/api/admin/media/${asset.id}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        media?: AdminMediaDTO[];
        error?: string;
      };
      if (!res.ok || !body.ok || !body.media) {
        flash("error", body.error || "Could not delete the file.");
        return;
      }
      setMedia(body.media);
      flash("ok", `Deleted ${asset.key}.`);
    } catch {
      flash("error", "Network error while deleting the file.");
    } finally {
      setBusyMediaId(null);
    }
  };

  const handleCopyUrl = async (asset: AdminMediaDTO) => {
    try {
      await navigator.clipboard.writeText(asset.url);
      setCopied(asset.id);
      window.setTimeout(() => {
        setCopied((current) => (current === asset.id ? null : current));
      }, 1800);
    } catch {
      flash("error", "Clipboard access was blocked by the browser.");
    }
  };

  return (
    <AdminShell
      heading="Media & Samples"
      description="Manage the sample artworks shown in the Studio and inspect every file stored for mouldings, samples and customer uploads."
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
              void loadAll();
            }}
            className="min-h-11 px-4 bg-[var(--ink)] text-[var(--paper)] text-sm"
          >
            Try again
          </button>
        </div>
      )}

      {loading && samples.length === 0 && media.length === 0 && !pageError && (
        <p className="font-sans-ui text-sm text-[var(--ink-soft)]">
          Loading media…
        </p>
      )}

      {/* Samples */}
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold">Studio sample artworks</h2>
          <p className="font-sans-ui text-xs text-[var(--ink-soft)] mt-1">
            These curated photographs appear under “Your Photograph” in the
            Studio and on the storefront craft section.
          </p>
        </div>

        <form
          onSubmit={handleUploadSample}
          className="bg-white border border-[var(--ink)]/10 p-5 md:p-6 space-y-4"
        >
          <h3 className="font-sans-ui text-sm font-semibold">Add sample artwork</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <label className={labelClass}>
              <span className="font-medium">Label</span>
              <input
                required
                value={sampleDraft.label}
                onChange={(e) =>
                  setSampleDraft({ ...sampleDraft, label: e.target.value })
                }
                placeholder="Shalimar Gardens, Lahore"
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              <span className="font-medium">Alt text (for screen readers)</span>
              <input
                value={sampleDraft.alt}
                onChange={(e) =>
                  setSampleDraft({ ...sampleDraft, alt: e.target.value })
                }
                placeholder="Optional — defaults to label"
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              <span className="font-medium">Slug (optional)</span>
              <input
                value={sampleDraft.slug}
                onChange={(e) =>
                  setSampleDraft({ ...sampleDraft, slug: e.target.value })
                }
                placeholder="Auto from label"
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              <span className="font-medium">Image file (JPG / PNG / WebP)</span>
              <input
                key={fileInputKey}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={(e) =>
                  setSampleDraft({
                    ...sampleDraft,
                    file: e.target.files?.[0] ?? null,
                  })
                }
                className="block w-full font-sans-ui text-xs file:mr-3 file:min-h-11 file:border-0 file:bg-[var(--ink)] file:px-4 file:text-[var(--paper)] file:text-xs file:font-medium"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={uploading}
            className="min-h-11 px-5 bg-[var(--ink)] text-[var(--paper)] font-sans-ui text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            {uploading ? "Uploading…" : "Upload sample"}
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {samples.map((sample) => {
            const busy = busySampleId === sample.id;
            return (
              <SampleCard
                key={`${sample.id}:${sample.label}:${sample.alt}:${sample.slug}:${sample.sortOrder}:${sample.isActive ? 1 : 0}`}
                sample={sample}
                busy={busy}
                onSave={(patch) => handleUpdateSample(sample.id, patch)}
                onDelete={() => handleDeleteSample(sample)}
              />
            );
          })}
        </div>
        {!loading && samples.length === 0 && !pageError && (
          <p className="font-sans-ui text-sm text-[var(--ink-soft)]">
            No samples yet — upload one above.
          </p>
        )}
      </section>

      {/* Media library */}
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold">Stored media</h2>
          <p className="font-sans-ui text-xs text-[var(--ink-soft)] mt-1">
            Every stored file in Cloudflare R2 (or local storage in dev). Public
            frame sprites and samples are served through <code>/api/media</code>;
            customer uploads stay private.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input className="min-h-11 w-full sm:w-64 bg-white border border-black/15 px-3" type="search" aria-label="Search stored media" placeholder="Search by filename" value={query} onChange={e=>setQuery(e.target.value)}/>
          <select className="border border-black/15 bg-white max-w-full" aria-label="Media type" value={kind} onChange={e=>setKind(e.target.value)}>
            <option value="">All types</option>
            {Array.from(new Set(media.map(a=>a.kind))).map(k=><option key={k} value={k}>{MEDIA_KIND_LABELS[k] || k}</option>)}
          </select>
          <span>{visible.length} files</span>
          <button className="ml-auto px-4 min-h-11 border border-black/15 bg-white" onClick={()=>setGrid(!grid)}>{grid ? "List view" : "Grid view"}</button>
        </div>
        <dialog aria-label="Media preview" ref={viewer} onClose={()=>setPreview(null)} className="m-auto w-[94vw] rounded-xl p-4">
          <div className="flex items-center gap-3 mb-3">
            <span className="truncate">{preview?.key}</span>
            <button className="ml-auto min-h-11 shrink-0 px-2" onClick={()=>setZoom(!zoom)}>{zoom ? "Fit" : "Zoom in"}</button>
            <button className="min-h-11 px-2" onClick={()=>viewer.current?.close()}>Close</button>
          </div>
          <div className="overflow-auto max-h-[72dvh] bg-stone-100">
            {preview && <img src={preview.url} alt={preview.key} className={zoom ? "w-[200%] max-w-none" : "w-full h-[70dvh] object-contain"}/>}
          </div>
        </dialog>
        <div className={"bg-white border border-[var(--ink)]/10 overflow-x-auto "+(grid?"media-grid":"")}>
          <table className="w-full text-left font-sans-ui text-xs">
            <thead className="bg-[var(--stone)]/60 text-[var(--ink-soft)]">
              <tr>
                <th className="py-2.5 px-3 font-medium">Preview</th>
                <th className="py-2.5 px-3 font-medium">Key</th>
                <th className="py-2.5 px-3 font-medium">Kind</th>
                <th className="py-2.5 px-3 font-medium">Size</th>
                <th className="py-2.5 px-3 font-medium">Uploaded</th>
                <th className="py-2.5 px-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((asset) => {
                const busy = busyMediaId === asset.id;
                return (
                  <tr
                    key={asset.id}
                    className="border-t border-[var(--ink)]/10 align-middle"
                  >
                    <td className="py-2.5 px-3">
                      <button aria-label={"Preview "+asset.key} onClick={()=>{setZoom(false);setPreview(asset);viewer.current?.showModal()}} className="w-12 h-12 bg-[var(--stone)] border border-[var(--ink)]/10 overflow-hidden flex items-center justify-center">
                        <img
                          src={asset.url}
                          alt=""
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] break-all max-w-[240px]">
                      {asset.key}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {MEDIA_KIND_LABELS[asset.kind] || asset.kind}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                      {formatBytes(asset.bytes)}
                      <span className="block text-[10px] text-[var(--ink-soft)]">
                        {asset.width}×{asset.height}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-[var(--ink-soft)]">
                      {new Date(asset.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(asset)}
                        className="min-h-9 px-2.5 border border-[var(--ink)]/20 bg-white hover:bg-[var(--stone)]"
                      >
                        {copied === asset.id ? "Copied ✓" : "Copy URL"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteMedia(asset)}
                        className="ml-2 min-h-9 px-2.5 border border-[var(--accent)]/30 text-[var(--accent)] hover:bg-[var(--accent)]/5 disabled:opacity-50"
                      >
                        {busy ? "Deleting…" : "Delete"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {visible.length === 0 && (
            <p className="p-5 font-sans-ui text-xs text-[var(--ink-soft)]">
              {media.length ? "No files match these filters." : "No stored media yet."}
            </p>
          )}
        </div>
      </section>
    </AdminShell>
  );
}

function SampleCard({
  sample,
  busy,
  onSave,
  onDelete,
}: {
  sample: AdminSampleDTO;
  busy: boolean;
  onSave: (
    patch: Partial<
      Pick<AdminSampleDTO, "label" | "alt" | "slug" | "sortOrder" | "isActive">
    >
  ) => void;
  onDelete: () => void;
}) {
  const [label, setLabel] = useState(sample.label);
  const [alt, setAlt] = useState(sample.alt);
  const [slug, setSlug] = useState(sample.slug);
  const dirty =
    label !== sample.label || alt !== sample.alt || slug !== sample.slug;

  return (
    <article className="bg-white border border-[var(--ink)]/10 overflow-hidden flex flex-col sm:flex-row">
      <div className="sm:w-40 aspect-[4/3] sm:aspect-auto sm:min-h-[168px] bg-[var(--stone)] shrink-0 overflow-hidden">
        <img
          src={sample.src}
          alt={sample.alt}
          className="w-full h-full object-cover"
        />
      </div>
      <div className="flex-1 p-4 space-y-2.5 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <code className="font-mono text-[10px] text-[var(--ink-soft)] truncate">
            {sample.key}
          </code>
          <span
            className={`shrink-0 px-2 py-0.5 text-[10px] font-medium ${
              sample.isActive
                ? "bg-[#e7efe9] text-[#1d4e31]"
                : "bg-[var(--stone)] text-[var(--ink-soft)]"
            }`}
          >
            {sample.isActive ? "Live" : "Hidden"}
          </span>
        </div>
        <label className="block font-sans-ui text-[11px] space-y-1">
          <span>Label</span>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full min-h-10 border border-[var(--ink)]/20 px-2.5 py-1.5 text-xs bg-white"
          />
        </label>
        <label className="block font-sans-ui text-[11px] space-y-1">
          <span>Alt text</span>
          <input
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            className="w-full min-h-10 border border-[var(--ink)]/20 px-2.5 py-1.5 text-xs bg-white"
          />
        </label>
        <label className="block font-sans-ui text-[11px] space-y-1">
          <span>Slug</span>
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="w-full min-h-10 border border-[var(--ink)]/20 px-2.5 py-1.5 text-xs bg-white font-mono"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2 pt-1 font-sans-ui text-xs">
          <button
            type="button"
            disabled={busy || !dirty || !label.trim()}
            onClick={() =>
              onSave({
                label: label.trim(),
                alt: alt.trim(),
                slug: slug.trim() || undefined,
              })
            }
            className="min-h-10 px-3 bg-[var(--ink)] text-[var(--paper)] font-medium disabled:opacity-40"
          >
            {busy ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onSave({ isActive: !sample.isActive })}
            className="min-h-10 px-3 border border-[var(--ink)]/20 hover:bg-[var(--stone)] disabled:opacity-40"
          >
            {sample.isActive ? "Hide" : "Publish"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onDelete}
            className="min-h-10 px-3 border border-[var(--accent)]/30 text-[var(--accent)] hover:bg-[var(--accent)]/5 disabled:opacity-40"
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
