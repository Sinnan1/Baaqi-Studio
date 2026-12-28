"use client";

import { finishBackground } from "@/lib/finish-background";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import AdminShell from "@/components/admin/AdminShell";
import type {
  AdminFramesData,
  AdminMoulding,
} from "@/lib/admin-client-types";
import type { FrameSizeSpec } from "@/lib/frames";

function readJson<T>(res: Response): Promise<T | null> {
  return res.json().catch(() => null) as Promise<T | null>;
}

async function fetchInventory(): Promise<{
  data?: AdminFramesData;
  error?: string;
}> {
  try {
    const res = await fetch("/api/admin/frames", { cache: "no-store" });
    const payload = await readJson<{
      ok?: boolean;
      data?: AdminFramesData;
      error?: string;
    }>(res);
    if (!res.ok || !payload?.ok || !payload.data) {
      return { error: payload?.error || "Could not load stock data." };
    }
    return { data: payload.data };
  } catch {
    return { error: "Network error while loading stock data. Please try again." };
  }
}

export default function AdminInventoryPage() {
  return <React.Suspense fallback="Loading inventory…"><Inventory /></React.Suspense>;
}

function Inventory() {
  const [query,setQuery] = useState("");
  const [familyFilter,setFamilyFilter] = useState("");
  const [selected,setSelected] = useState<string[]>([]);
  const [sizeId,setSizeId] = useState("");
  const [action,setAction] = useState("in");
  const soldOut = useSearchParams().get("stock") === "out";
  const [data, setData] = useState<AdminFramesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [undo,setUndo] = useState<{id:string; body:Record<string,unknown>; key:string} | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await fetchInventory();
    if (result.error || !result.data) {
      setError(result.error || "Could not load stock data.");
      setLoading(false);
      return;
    }
    setData(result.data);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const result = await fetchInventory();
      if (cancelled) return;
      if (result.error || !result.data) {
        setError(result.error || "Could not load stock data.");
        setLoading(false);
        return;
      }
      setData(result.data);
      setLoading(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  const patchMoulding = useCallback(
    async (
      id: string,
      body: Record<string, unknown>,
      pendingKey: string,
      message: string,
      previous?: Record<string,unknown>
    ) => {
      setPending(pendingKey);
      setUndo(null);
      setError(null);
      setNotice(null);
      try {
        const res = await fetch(id ? `/api/admin/frames/${id}` : "/api/admin/inventory", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const payload = await readJson<{
          ok?: boolean;
          data?: AdminFramesData;
          error?: string;
        }>(res);
        if (!res.ok || !payload?.ok || !payload.data) {
          setError(payload?.error || "Could not save this change.");
          return;
        }
        setData(payload.data);
        if (!id) setSelected([]);
        if (previous) setUndo({id,body:previous,key:pendingKey});
        setNotice(message);
        window.setTimeout(() => {
          setNotice((current) => (current === message ? null : current));
        }, 8000);
      } catch {
        setError("Network error while saving. Please try again.");
      } finally {
        setPending(null);
      }
    },
    []
  );

  const grouped = useMemo(() => {
    if (!data) return [];
    return data.families
      .filter(f=>!familyFilter || f.id===familyFilter)
      .map((family) => ({
        family,
        mouldings: data.mouldings.filter((m) => m.familyId === family.id && (!soldOut || !m.isInStock) && [m.name,m.finishTag,m.sku,family.name].join(" ").toLowerCase().includes(query.trim().toLowerCase())),
      }))
      .filter((group) => group.mouldings.length > 0);
  }, [data, soldOut, query, familyFilter]);

  const sizes: FrameSizeSpec[] = data?.sizes ?? [];

  const stats = useMemo(() => {
    if (!data) return { total: 0, outOfStock: 0, sizesOffered: 0, sizesInStock: 0 };
    let outOfStock = 0;
    for (const m of data.mouldings) {
      if (!m.isInStock) outOfStock += 1;
    }
    const totalCells = data.mouldings.length * sizes.length;
    return {
      total: data.mouldings.length,
      outOfStock,
      sizesOffered: Math.max(0, totalCells - data.mouldings.reduce((off, m) => {
        const unavailable = m.sizeRules.filter((r) => !r.isAvailable).length;
        return off + unavailable;
      }, 0)),
      sizesInStock: Math.max(0, totalCells - data.mouldings.reduce((off, m) => {
        const blocked = m.sizeRules.filter(
          (r) => !r.isAvailable || !r.isInStock
        ).length;
        return off + blocked;
      }, 0)),
    };
  }, [data, sizes.length]);

  const visible = grouped.flatMap(group=>group.mouldings);
  const chosen = new Set(selected);
  const field = action==="offer" || action==="hide" ? "isAvailable" : "isInStock";
  const value = action==="in" || action==="offer";
  const changes = visible.filter(m=>{
    if (!chosen.has(m.id)) return false;
    const current = sizeId ? m.sizeRules.find(r=>r.sizeId===sizeId)?.[field] ?? true : m.isInStock;
    return current!==value;
  });
  const applyBulk = ()=>{
    const target = sizes.find(s=>s.id===sizeId)?.code || "Colour stock";
    const label = {in:"In stock",out:"Sold out",offer:"Offered",hide:"Not offered"}[action];
    if (!window.confirm(target+" → "+label+" for "+changes.length+" colours? This updates the storefront immediately.")) return;
    const body = {ids:changes.map(m=>m.id),sizeId:sizeId || undefined,field,value};
    void patchMoulding("",body,"bulk",changes.length+" colours updated.",{...body,value:!value});
  };

  const handleColourStock = (m: AdminMoulding) => {
    const next = !m.isInStock;
    void patchMoulding(
      m.id,
      { isInStock: next },
      `m:${m.id}`,
      `${m.name} marked ${next ? "in stock" : "out of stock"}.`,
      {isInStock:m.isInStock}
    );
  };

  const handleSizeAvailable = (
    m: AdminMoulding,
    sizeId: string,
    sizeLabel: string,
    next: boolean
  ) => {
    void patchMoulding(
      m.id,
      { sizeRules: [{ sizeId, isAvailable: next }] },
      `r:${m.id}:${sizeId}`,
      `${m.name} · ${sizeLabel} ${next ? "is now offered" : "is no longer offered"}.`,
      {sizeRules:[{sizeId,isAvailable:!next}]}
    );
  };

  const handleSizeStock = (
    m: AdminMoulding,
    sizeId: string,
    sizeLabel: string,
    next: boolean
  ) => {
    void patchMoulding(
      m.id,
      { sizeRules: [{ sizeId, isInStock: next }] },
      `r:${m.id}:${sizeId}`,
      `${m.name} · ${sizeLabel} marked ${next ? "in stock" : "out of stock"}.`,
      {sizeRules:[{sizeId,isInStock:!next}]}
    );
  };

  return (
    <AdminShell
      heading="Stock &amp; Availability"
      description="Toggle colour stock and per-size offer/stock. Changes go live on the storefront immediately."
      actions={
        <>
          <Link
            href="/admin/frames"
            className="inline-flex items-center min-h-11 px-4 text-xs font-medium border border-[var(--ink)]/20 bg-white hover:bg-[var(--stone)] transition-colors"
          >
            Frame Manager
          </Link>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setError(null);
              setNotice(null);
              void load();
            }}
            disabled={loading}
            className="inline-flex items-center min-h-11 px-4 text-xs font-medium border border-[var(--ink)]/20 bg-white hover:bg-[var(--stone)] disabled:opacity-50 transition-colors"
          >
            Refresh
          </button>
        </>
      }
    >
      <div aria-live="polite" className="font-sans-ui text-sm">
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#f4e6e7] border border-[var(--accent)]/25 text-[var(--accent)]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setLoading(true);
                void load();
              }}
              className="underline font-medium"
            >
              Retry
            </button>
          </div>
        )}
        {notice && !error && (
          <div role="status" className="fixed bottom-5 right-5 z-40 max-w-[90vw] shadow-lg rounded-lg px-4 py-3 bg-[#e7efe9] border border-[#1d4e31]/20 text-[#1d4e31]">
            {notice}
            {undo && <button className="ml-4 min-h-10 underline" onClick={()=>void patchMoulding(undo.id,undo.body,undo.key,"Change undone.")}>Undo</button>}
          </div>
        )}
      </div>

      {loading && !data ? (
        <div className="bg-white border border-[var(--ink)]/10 p-10 text-center font-sans-ui text-sm text-[var(--ink-soft)]">
          Loading stock…
        </div>
      ) : !data ? null : data.mouldings.length === 0 ? (
        <div className="bg-white border border-[var(--ink)]/10 p-10 text-center font-sans-ui text-sm text-[var(--ink-soft)] space-y-3">
          <p>No mouldings exist yet.</p>
          <Link
            href="/admin/frames"
            className="inline-flex items-center min-h-11 px-5 bg-[var(--ink)] text-[var(--paper)] text-xs font-medium"
          >
            Create your first moulding
          </Link>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-sans-ui">
            {[
              { label: "Mouldings", value: stats.total },
              { label: "Mouldings out of stock", value: stats.outOfStock },
              { label: "Size offers active", value: stats.sizesOffered },
              { label: "Size variants in stock", value: stats.sizesInStock },
            ].map((item) => (
              <div
                key={item.label}
                className="bg-white border border-[var(--ink)]/10 px-4 py-3"
              >
                <dt className="text-[11px] uppercase tracking-[0.14em] text-[var(--ink-soft)]">
                  {item.label}
                </dt>
                <dd className="text-2xl font-semibold tabular-nums mt-0.5">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="space-y-6">
            <div className="flex flex-wrap gap-3 items-center">
              <input type="search" aria-label="Search inventory" value={query} onChange={e=>setQuery(e.target.value)} className="bg-white min-h-11 px-3 border border-black/15 w-full sm:w-64" placeholder="Name, finish or SKU"/>
              <select aria-label="Filter by family" className="max-w-full border border-black/15 bg-white" value={familyFilter} onChange={e=>setFamilyFilter(e.target.value)}>
                <option value="">All families</option>
                {data.families.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <Link className="inline-block underline py-3" href={soldOut ? "/admin/inventory" : "/admin/inventory?stock=out"}>
              {soldOut ? "Showing sold-out colours · Show all" : "Show sold-out colours only"}
            </Link>
            </div>
            {visible.length>0 && <fieldset disabled={!!pending} className="bg-white border border-black/10 rounded-xl flex flex-wrap gap-3 items-center p-4">
              <label className="flex gap-2 items-center min-h-11">
                <input type="checkbox" checked={visible.every(m=>chosen.has(m.id))} onChange={e=>setSelected(e.target.checked ? visible.map(m=>m.id) : [])}/>
                Select all {visible.length} results
              </label>
              <select aria-label="Inventory target" className="bg-white border border-black/15 max-w-full" value={sizeId} onChange={e=>{setSizeId(e.target.value);setAction("in")}}>
                <option value="">Colour stock</option>
                {sizes.map(s=><option key={s.id} value={s.id}>{s.code}</option>)}
              </select>
              <select aria-label="Bulk action" className="bg-white border border-black/15 max-w-full" value={action} onChange={e=>setAction(e.target.value)}>
                <option value="in">Mark in stock</option><option value="out">Mark sold out</option>
                {sizeId && <><option value="offer">Offer size</option><option value="hide">Stop offering size</option></>}
              </select>
              <button className="bg-[#25372f] px-4 min-h-11 text-white disabled:opacity-50" disabled={!changes.length || changes.length>500} onClick={applyBulk}>
                {pending==="bulk"?"Saving…":"Update "+changes.length+" colours"}
              </button>
              <span className="text-xs">{visible.filter(m=>chosen.has(m.id)).length} visible selected · Only changed rows apply{changes.length>500 && " · Select up to 500 changes"}</span>
              {!!selected.length && <button className="underline min-h-10" onClick={()=>setSelected([])}>Clear selection</button>}
            </fieldset>}
            {!grouped.length && <p>No matching colours.</p>}
            {grouped.map(({ family, mouldings }) => (
              <section
                key={family.id}
                aria-labelledby={`family-${family.id}`}
                className="bg-white border border-[var(--ink)]/10 overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-[var(--stone)]/60 border-b border-[var(--ink)]/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <h2
                      id={`family-${family.id}`}
                      className="text-xl font-bold"
                    >
                      {family.name}
                    </h2>
                    {family.urduName && (
                      <span
                        dir="rtl"
                        lang="ur"
                        className="font-urdu text-lg text-[var(--accent)] leading-none"
                      >
                        {family.urduName}
                      </span>
                    )}
                  </div>
                  <span className="font-sans-ui text-xs text-[var(--ink-soft)]">
                    {mouldings.length}{" "}
                    {mouldings.length === 1 ? "moulding" : "mouldings"}
                  </span>
                </div>

                <div className="overflow-auto max-h-[65vh]">
                  <table className="stock-table w-full text-left text-xs font-sans-ui min-w-[680px]">
                    <thead>
                      <tr className="border-b border-[var(--ink)]/10 text-[var(--ink-soft)] uppercase tracking-wider">
                        <th scope="col" className="py-3 px-5">
                          Colour / Finish
                        </th>
                        <th scope="col" className="py-3 px-4 text-center">
                          Colour stock
                        </th>
                        {sizes.map((size) => (
                          <th
                            key={size.id}
                            scope="col"
                            className="py-3 px-4 text-center"
                          >
                            <span className="block text-[var(--ink)]">
                              {size.code}
                            </span>
                            <span className="block text-[10px] font-normal normal-case tracking-normal text-[var(--ink-soft)]">
                              {size.label}
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {mouldings.map((m) => {
                        const colourOn = m.isInStock;
                        const colourPending = pending === `m:${m.id}`;
                        const ruleBySize = new Map(
                          m.sizeRules.map((rule) => [rule.sizeId, rule])
                        );
                        return (
                          <tr
                            key={m.id}
                            className="border-b border-[var(--ink)]/5 last:border-b-0"
                          >
                            <td className="py-3.5 px-5">
                              <div className="flex items-center gap-3">
                                <input type="checkbox" aria-label={"Select "+m.name} disabled={!!pending} checked={chosen.has(m.id)}
                                  onChange={e=>setSelected(e.target.checked ? [...selected,m.id] : selected.filter(id=>id!==m.id))}/>
                                <span
                                  aria-hidden="true"
                                  className="w-5 h-5 rounded-full border border-black/15 shrink-0"
                                  style={{ background: finishBackground(m) }}
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm text-[var(--ink)]">
                                    {m.finishTag}
                                  </p>
                                  <p className="text-[11px] text-[var(--ink-soft)]">
                                    {m.name}
                                    {!m.isActive ? " · inactive" : ""}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <button
                                type="button"
                                onClick={() => handleColourStock(m)}
                                disabled={!!pending}
                                aria-pressed={colourOn}
                                aria-label={`Colour stock for ${m.name}: ${
                                  colourOn ? "in stock" : "sold out"
                                }`}
                                className={`min-h-9 px-3 py-1 text-[11px] font-medium border transition-colors disabled:opacity-50 ${
                                  colourOn
                                    ? "bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]"
                                    : "bg-white text-[var(--accent)] border-[var(--accent)]/40"
                                }`}
                              >
                                {colourPending
                                  ? "Saving…"
                                  : colourOn
                                  ? "In Stock"
                                  : "Sold Out"}
                              </button>
                            </td>
                            {sizes.map((size) => {
                              const rule = ruleBySize.get(size.id);
                              const isAvailable = rule?.isAvailable ?? true;
                              const isInStock = rule?.isInStock ?? true;
                              const rowPending =
                                pending === `r:${m.id}:${size.id}`;
                              return (
                                <td
                                  key={size.id}
                                  className="py-3.5 px-4 text-center"
                                >
                                  <div className="inline-flex flex-col items-center gap-1.5">
                                    <label className="inline-flex items-center gap-1.5 min-h-7 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={isAvailable}
                                        disabled={!!pending}
                                        onChange={(e) =>
                                          handleSizeAvailable(
                                            m,
                                            size.id,
                                            size.label,
                                            e.target.checked
                                          )
                                        }
                                        aria-label={`Offer ${size.label} in ${m.name}`}
                                        className="accent-[var(--ink)] w-4 h-4"
                                      />
                                      <span className="text-[10px] text-[var(--ink-soft)]">
                                        Offer
                                      </span>
                                    </label>
                                    {isAvailable && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSizeStock(
                                            m,
                                            size.id,
                                            size.label,
                                            !isInStock
                                          )
                                        }
                                        disabled={!!pending}
                                        aria-pressed={isInStock}
                                        aria-label={`${size.label} stock for ${
                                          m.name
                                        }: ${
                                          isInStock ? "in stock" : "out of stock"
                                        }`}
                                        className={`min-h-8 px-2.5 py-0.5 text-[10px] font-medium rounded-sm transition-colors disabled:opacity-50 ${
                                          isInStock
                                            ? "bg-[#e7efe9] text-[#1d4e31]"
                                            : "bg-[#f4e6e7] text-[var(--accent)]"
                                        }`}
                                      >
                                        {rowPending
                                          ? "…"
                                          : isInStock
                                          ? "In stock"
                                          : "Out of stock"}
                                      </button>
                                    )}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </AdminShell>
  );
}
