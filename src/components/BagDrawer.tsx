"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  getBag,
  removeBagItem,
  updateBagQty,
  type BagItem,
} from "@/lib/store";

interface BagDrawerProps {
  open: boolean;
  onClose: () => void;
}

export default function BagDrawer({ open, onClose }: BagDrawerProps) {
  const [items, setItems] = useState<BagItem[]>([]);

  useEffect(() => {
    const sync = () => setItems(getBag());
    sync();
    window.addEventListener("frame-atelier-store-update", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("frame-atelier-store-update", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const subtotal = items.reduce(
    (sum, item) => sum + item.unitPricePkr * item.quantity,
    0
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end font-sans-ui">
      <div
        className="absolute inset-0 bg-[#141413]/35 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside className="relative z-10 w-full max-w-md bg-[#f6f5f1] h-full flex flex-col border-l border-[#141413]/15 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#141413]/10 bg-white">
          <h2 className="font-serif text-2xl font-bold">Your Bag</h2>
          <button
            onClick={onClose}
            className="text-xs uppercase tracking-widest text-[#5b564e] hover:text-[#141413] py-2 px-2"
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto [scrollbar-gutter:stable] p-6 space-y-4">
          {items.length === 0 ? (
            <div className="text-center py-16 space-y-3">
              <p className="font-serif text-2xl text-[#5b564e]">
                Your bag is empty
              </p>
              <p className="text-xs text-[#5b564e]">
                Configure a framed print or empty ornate frame in the Studio.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="bg-white p-4 border border-[#141413]/10 flex gap-4"
              >
                <div className="w-16 h-20 bg-[#ece9e0] shrink-0 overflow-hidden flex items-center justify-center border border-[#141413]/10">
                  {item.mode === "framed" && item.artworkSrc ? (
                    <img
                      src={item.artworkSrc}
                      alt={item.mouldingName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-[9px] text-center px-1 text-[#5b564e] uppercase tracking-wider">
                      Empty Frame
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between gap-2">
                    <h3 className="font-medium text-sm truncate">
                      {item.mouldingName}
                    </h3>
                    <button
                      onClick={() => removeBagItem(item.id)}
                      className="text-[11px] text-[#5b564e] hover:text-[#141413]"
                    >
                      Remove
                    </button>
                  </div>
                  <p className="text-xs text-[#5b564e] mt-0.5">
                    {item.mode === "framed" ? "Framed Print" : "Empty Frame"} ·{" "}
                    {item.sizeCode} ({item.orientation})
                  </p>
                  <p className="text-[11px] text-[#5b564e]">
                    {item.dimensionsMm}
                  </p>
                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-[#141413]/15 text-xs">
                      <button
                        onClick={() => updateBagQty(item.id, -1)}
                        className="px-3 py-1.5 hover:bg-[#f3f1eb]"
                      >
                        −
                      </button>
                      <span className="inline-block w-9 text-center tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateBagQty(item.id, 1)}
                        className="px-3 py-1.5 hover:bg-[#f3f1eb]"
                      >
                        +
                      </button>
                    </div>
                    <span className="w-[124px] shrink-0 text-right text-sm font-semibold tabular-nums">
                      PKR {(item.unitPricePkr * item.quantity).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-6 bg-white border-t border-[#141413]/10 space-y-4">
          <div className="flex justify-between text-sm">
            <span className="text-[#5b564e]">Subtotal</span>
            <span className="min-w-[116px] text-right font-semibold text-base tabular-nums">
              PKR {subtotal.toLocaleString()}
            </span>
          </div>
          <p className="text-[11px] text-[#5b564e]">
            Shipping calculated at checkout · 100% prepaid via Safepay (no COD).
          </p>
          <Link
            href={items.length > 0 ? "/checkout" : "/studio"}
            onClick={onClose}
            className="block w-full text-center py-3.5 bg-[#141413] text-[#f6f5f1] text-sm font-medium tracking-wide hover:bg-[#2a2824] transition-colors"
          >
            {items.length > 0 ? "Proceed to Prepaid Checkout" : "Open Studio"}
          </Link>
        </div>
      </aside>
    </div>
  );
}
