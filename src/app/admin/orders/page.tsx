"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  getOrders,
  ORDER_STATUS_STEPS,
  updateOrder,
  type LocalOrder,
  type OrderStatus,
} from "@/lib/store";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<LocalOrder[]>([]);

  useEffect(() => {
    const sync = () => setOrders(getOrders());
    sync();
    window.addEventListener("frame-atelier-store-update", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("frame-atelier-store-update", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const downloadJobCard = (order: LocalOrder) => {
    const lines = [
      `BAAQI (باقی) — WORKSHOP JOB TICKET`,
      `Order: ${order.orderCode}`,
      `Status: ${order.status}`,
      `Customer: ${order.customerName} (${order.customerPhone})`,
      `Ship To: ${order.shippingAddress}, ${order.shippingCity} [${order.shippingTier}]`,
      `Payment: ${order.paymentMethod} — PKR ${order.totalPkr.toLocaleString()}`,
      `----------------------------------------`,
      ...order.items.map(
        (it, i) =>
          `${i + 1}. [${it.mode === "framed" ? "FRAMED PRINT" : "EMPTY FRAME"}] ${it.mouldingName} | ${it.sizeCode} (${it.dimensionsMm}) | ${it.orientation} | Qty ${it.quantity}`
      ),
      `----------------------------------------`,
      `Printer: Epson EcoTank L18050 (Borderless Min, sRGB 360 DPI)`,
    ].join("\n");

    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${order.orderCode}-job-ticket.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#f6f5f1] text-[#141413] font-sans-ui">
      <header className="flex items-center justify-between px-6 md:px-10 py-4 border-b border-[#141413]/10 bg-white text-sm">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-bold tracking-[0.2em] uppercase">
            BAAQI
          </Link>
          <span className="text-[#5b564e]">/ Admin / Orders Queue</span>
        </div>
        <div className="flex items-center gap-6">
          <Link
            href="/admin/inventory"
            className="text-[#5b564e] hover:text-[#141413]"
          >
            Inventory
          </Link>
          <Link
            href="/admin/skins"
            className="text-[#5b564e] hover:text-[#141413]"
          >
            Skin Maker
          </Link>
          <Link href="/studio" className="font-medium border-b border-[#141413]">
            Studio
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10 space-y-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="font-serif text-4xl font-bold">Production Queue</h1>
            <p className="text-sm text-[#5b564e] mt-1">
              Manage paid orders, update workshop status, enter courier tracking, and download job tickets.
            </p>
          </div>
          <span className="inline-flex w-[84px] shrink-0 items-center justify-center whitespace-nowrap text-xs font-medium bg-white px-3 py-1.5 border border-[#141413]/10">
            {orders.length === 1 ? (
              <span key="one" className="tabular-nums">
                1 Order
              </span>
            ) : (
              <span key="many" className="tabular-nums">
                {orders.length} Orders
              </span>
            )}
          </span>
        </div>

        {orders.length === 0 ? (
          <div className="bg-white p-12 border border-[#141413]/10 text-center space-y-3">
            <p className="font-serif text-2xl text-[#5b564e]">
              No orders in the queue yet
            </p>
            <p className="text-xs text-[#5b564e]">
              Add a frame in the Studio and complete the demo prepaid checkout to see it appear here.
            </p>
            <Link
              href="/studio"
              className="inline-block mt-2 px-6 py-3 bg-[#141413] text-white text-sm"
            >
              Open Studio
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <div
                key={order.orderCode}
                className="bg-white border border-[#141413]/10 p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/track/${order.orderCode}`}
                        className="font-serif text-2xl font-bold hover:text-[var(--accent)]"
                      >
                        {order.orderCode}
                      </Link>
                      <span className="text-[11px] px-2 py-0.5 bg-[#ece9e0] font-medium">
                        {order.shippingTier}
                      </span>
                    </div>
                    <p className="text-xs text-[#5b564e] mt-1">
                      {order.customerName} · {order.customerPhone} ·{" "}
                      {order.shippingCity} · PKR{" "}
                      {order.totalPkr.toLocaleString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={order.status}
                      onChange={(e) =>
                        updateOrder(order.orderCode, {
                          status: e.target.value as OrderStatus,
                        })
                      }
                      className="border border-[#141413]/20 px-3 py-1.5 text-xs bg-white font-medium"
                    >
                      {ORDER_STATUS_STEPS.map((step) => (
                        <option key={step.key} value={step.key}>
                          {step.label}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => downloadJobCard(order)}
                      className="px-3 py-1.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#2a2824]"
                    >
                      Job Ticket
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[#141413]/10">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="bg-[#f6f5f1] p-3 text-xs flex justify-between items-center"
                    >
                      <div>
                        <span
                          className={`inline-block mr-2 px-1.5 py-0.5 text-[10px] font-semibold ${
                            item.mode === "framed"
                              ? "bg-[#141413] text-white"
                              : "bg-[#dcd7ca] text-[#141413]"
                          }`}
                        >
                          {item.mode === "framed" ? "FRAMED" : "EMPTY"}
                        </span>
                        <strong>{item.mouldingName}</strong> · {item.sizeCode} (
                        {item.orientation}) × {item.quantity}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <input
                    placeholder="Courier (e.g. TCS, PostEx, In-House Rider)"
                    defaultValue={order.courierName || ""}
                    onBlur={(e) =>
                      updateOrder(order.orderCode, {
                        courierName: e.target.value,
                      })
                    }
                    className="border border-[#141413]/15 px-3 py-1.5 text-xs"
                  />
                  <input
                    placeholder="Tracking Number"
                    defaultValue={order.trackingCode || ""}
                    onBlur={(e) =>
                      updateOrder(order.orderCode, {
                        trackingCode: e.target.value,
                      })
                    }
                    className="border border-[#141413]/15 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
