"use client";

import { finishBackground } from "@/lib/finish-background";
import React, { useEffect, useEffectEvent, useState } from "react";
import Link from "next/link";
import WallGroup from "./WallGroup";
import BagPhoto from "./BagPhoto";
import PhotoEditor from "./PhotoEditor";
import { createCrop } from "@/lib/crop";
import {
  getBag,
  removeBagItem,
  updateBagCrop,
  updateBagQty,
  type BagComposition,
  type BagItem,
} from "@/lib/store";

interface BagDrawerProps {
  open: boolean;
  onClose: () => void;
}

export default function BagDrawer({ open, onClose }: BagDrawerProps) {
  return open ? <OpenBag onClose={onClose} /> : null;
}

function OpenBag({ onClose }: Pick<BagDrawerProps, "onClose">) {
  const [items, setItems] = useState<BagItem[]>(getBag);
  const [pendingOrderCode] = useState(() => {
    try {
      const raw = window.sessionStorage.getItem("baaqi_pending_order_v1");
      const code = raw && JSON.parse(raw)?.orderCode;
      return typeof code === "string" ? code : null;
    } catch {
      return null;
    }
  });
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const [legacy, setLegacy] = useState<Record<string, BagComposition>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = items.find(item => item.id === editingId);
  const composition = editing && (editing.composition ?? legacy[editing.id]);
  const closeDrawer = useEffectEvent(onClose);

  useEffect(() => {
    const sync = () => setItems(getBag());
    window.addEventListener("frame-atelier-store-update", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("frame-atelier-store-update", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof Element && e.target.closest("dialog"))) {
        closeDrawer();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, []);

  const subtotal = items.reduce(
    (sum, item) => sum + item.unitPricePkr * item.quantity,
    0
  );
  const unitCount = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end font-sans-ui"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
    >
      <div
        className="absolute inset-0 bg-[var(--ink)]/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside className="relative z-10 w-full max-w-md bg-[var(--paper)] h-full flex flex-col border-l border-[var(--ink)]/15 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[var(--ink)]/10 bg-[var(--paper)]">
          <div className="flex items-baseline gap-2.5">
            <h2
              className="text-2xl font-bold text-[var(--ink)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Your Bag
            </h2>
            <span className="text-xs text-[var(--ink-soft)]">({unitCount})</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs uppercase tracking-widest text-[var(--ink-soft)] hover:text-[var(--accent)] py-2 px-2"
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto [scrollbar-gutter:stable] p-6 space-y-4">
          {pendingOrderCode && (
            <div className="bg-[var(--stone)] border border-[var(--ink)]/12 px-4 py-3 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-[var(--ink)] truncate">
                  Unfinished order {pendingOrderCode}
                </p>
                <p className="text-[var(--ink-soft)]">
                  Still awaiting payment
                </p>
              </div>
              <Link
                href={`/track/${encodeURIComponent(pendingOrderCode)}`}
                onClick={onClose}
                className="shrink-0 font-semibold text-[var(--accent)] underline underline-offset-2 hover:opacity-80"
              >
                Resume →
              </Link>
            </div>
          )}
          {items.length === 0 ? (
            <div className="text-center py-16 space-y-3">
              <p
                className="text-2xl text-[var(--ink-soft)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Your bag is empty
              </p>
              <p className="text-xs text-[var(--ink-soft)]">
                Configure a framed print or empty ornate frame in the Studio.
              </p>
            </div>
          ) : (
            items.map((item) => item.composition?.wall ? (items.find(i => i.composition?.wall?.id === item.composition?.wall?.id) === item ? <WallGroup key={item.id} items={items} first={item} /> : null) : (
              <div
                key={item.id}
                className="bg-white p-4 border border-[var(--ink)]/10 flex gap-4"
              >
                <div className="w-16 h-20 bg-[var(--stone)] shrink-0 overflow-hidden flex items-center justify-center border border-[var(--ink)]/10 p-1">
                  {item.mode === "framed" && item.artworkPreviewUrl ? (
                    brokenThumbs[item.id] ? (
                      <Link
                        href="/studio"
                        onClick={onClose}
                        className="text-[9px] leading-tight text-center text-[var(--accent)] underline px-0.5"
                      >
                        Re-upload photo
                      </Link>
                    ) : (
                      <BagPhoto
                        src={item.artworkPreviewUrl}
                        alt={`Uploaded photograph for ${item.mouldingName}`}
                        composition={item.composition ?? legacy[item.id]}
                        onLoad={image => {
                          if (item.composition || legacy[item.id]) return;
                          // Older lines stored the opening as a label and no image dimensions.
                          const match = /^(\d+) × (\d+) mm$/.exec(item.dimensionsMm);
                          if (!match) return;
                          const source = { width: image.naturalWidth, height: image.naturalHeight };
                          const opening = { widthMm: Number(match[1]), heightMm: Number(match[2]) };
                          if (!opening.widthMm || !opening.heightMm) return;
                          const crop = createCrop(source, opening);
                          setLegacy(prev => ({ ...prev, [item.id]: { ...source, ...opening, crop } }));
                        }}
                        onError={() =>
                          setBrokenThumbs((prev) => ({ ...prev, [item.id]: true }))
                        }
                      />
                    )
                  ) : (
                    <span
                      aria-hidden="true"
                      className="w-8 h-8 rounded-full border border-white/70 shadow-sm"
                      style={{
                        background: finishBackground(item),
                      }}
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between gap-2">
                    <h3 className="font-medium text-sm truncate text-[var(--ink)]">
                      {item.mouldingName}
                    </h3>
                    <button
                      type="button"
                      onClick={() => removeBagItem(item.id)}
                      className="min-h-11 px-2 -mr-2 -my-2 text-xs text-[var(--ink-soft)] hover:text-[var(--accent)]"
                    >
                      Remove
                    </button>
                  </div>
                  <p className="text-xs text-[var(--ink-soft)] mt-0.5">
                    {item.mode === "framed" ? "Framed Print" : "Empty Frame"} ·{" "}
                    {item.sizeCode} ({item.orientation})
                  </p>
                  <p className="text-xs text-[var(--ink-soft)]/80">
                    {item.dimensionsMm}
                    {item.finishTag ? ` · ${item.finishTag}` : ""}
                  </p>
                  {item.artworkPreviewUrl && !brokenThumbs[item.id] && (item.composition ?? legacy[item.id]) && (
                    <button type="button" aria-haspopup="dialog" onClick={() => setEditingId(item.id)}
                      className="min-h-11 text-xs font-medium text-[var(--accent)] underline underline-offset-4">
                      Edit crop
                    </button>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-1">
                    <div className="inline-flex items-center border border-[var(--ink)]/15 text-xs">
                      <button
                        type="button"
                        onClick={() => updateBagQty(item.id, -1)}
                        className="min-h-11 min-w-11 hover:bg-[var(--stone)] transition-colors"
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="inline-block w-9 text-center tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateBagQty(item.id, 1)}
                        disabled={item.quantity >= 20}
                        className="min-h-11 min-w-11 hover:bg-[var(--stone)] disabled:opacity-40 transition-colors"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                    <span className="ml-auto shrink-0 text-right text-sm font-semibold tabular-nums text-[var(--ink)]">
                      PKR{" "}
                      {(item.unitPricePkr * item.quantity).toLocaleString(
                        "en-US"
                      )}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-6 bg-white border-t border-[var(--ink)]/10 space-y-4">
          <div className="flex justify-between text-sm">
            <span className="text-[var(--ink-soft)]">Subtotal</span>
            <span className="min-w-[116px] text-right font-semibold text-base tabular-nums text-[var(--ink)]">
              PKR {subtotal.toLocaleString("en-US")}
            </span>
          </div>
          <p className="text-xs text-[var(--ink-soft)]">
            Shipping calculated at checkout. 100% prepaid via Raast or bank
            transfer, verified before print.
          </p>
          <div className="space-y-2.5">
            <Link
              href={items.length > 0 ? "/checkout" : "/studio"}
              onClick={onClose}
              className="flex items-center justify-center gap-2.5 w-full min-h-12 bg-[var(--accent)] text-[var(--paper)] text-sm font-medium tracking-wide hover:bg-[var(--accent-soft)] transition-colors"
            >
              <span>{items.length > 0 ? "Proceed to Checkout" : "Open Studio"}</span>
              <span aria-hidden="true">→</span>
            </Link>
            {items.length > 0 && (
              <Link
                href="/studio"
                onClick={onClose}
                className="flex items-center justify-center w-full min-h-11 border border-[var(--ink)]/20 text-[var(--ink)] text-xs uppercase tracking-[0.16em] font-medium hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
              >
                Add Another Frame
              </Link>
            )}
          </div>
        </div>
      </aside>
      {editing?.artworkPreviewUrl && composition && (
        <PhotoEditor
          photo={{ ...composition, previewUrl: editing.artworkPreviewUrl }}
          widthMm={composition.widthMm} heightMm={composition.heightMm}
          initial={{
            zoom: 1 / Math.max(composition.crop.width, composition.crop.height),
            focusX: composition.crop.x + composition.crop.width / 2,
            focusY: composition.crop.y + composition.crop.height / 2,
          }}
          saveLabel="Save to bag"
          onCancel={() => setEditingId(null)}
          onSave={adjustment => {
            const crop = createCrop(composition, composition, adjustment);
            if (!updateBagCrop(editing.id, { ...composition, crop })) return false;
            setEditingId(null);
          }}
        />
      )}
    </div>
  );
}
