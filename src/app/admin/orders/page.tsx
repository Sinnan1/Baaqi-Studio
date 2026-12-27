"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Branding } from "@/lib/studio-settings";
import OrderDocuments from "@/components/admin/OrderDocuments";
import AdminShell from "@/components/admin/AdminShell";
import Hardware from "./Hardware";
import OrderGuides from "@/components/OrderGuides";
import { slotLabel } from "@/lib/sets/line";
import BagPhoto from "@/components/BagPhoto";
import {
  ORDER_STATUS_LABELS,
  type AdminOrderDTO,
  type OrderStatusValue,
} from "@/lib/order-types";

const tasks = [
  ["review","Review prints"],["request","Request frames"],["receive","Awaiting frames"],
  ["print","Print photos"],["prepare","Start production"],["frame","Start framing"],
  ["pack","Pack"],["dispatch","Dispatch"],
] as const;

function workshopTasks(order:AdminOrderDTO, files:string[] = []) {
  if (!order.paymentVerifiedAt || !["PAID","PRINT_READY","IN_FRAMING","PACKED"].includes(order.status)) return [];
  if (order.reviewRequired) return ["review"];
  if (order.status==="IN_FRAMING") return ["pack"];
  if (order.status==="PACKED") return ["dispatch"];
  const pending:string[] = [];
  if (order.items.some(i=>!i.framesRequested && !i.framesReceived)) pending.push("request");
  if (order.items.some(i=>i.framesRequested && !i.framesReceived)) pending.push("receive");
  if (order.items.some(i=>i.mode==="framed" && !i.printed)) pending.push("print");
  if (order.status==="PAID" && order.items.every(i=>i.mode==="empty" || i.fileReady || files.includes(i.id))) pending.push("prepare");
  if (!pending.length && order.status==="PRINT_READY") pending.push("frame");
  return pending;
}

function WorkshopProgress({order,files}:{order:AdminOrderDTO;files:string[]}) {
  const pending = workshopTasks(order,files);
  if (!pending.length) return null;
  const photos = order.items.filter(i=>i.mode==="framed");
  const steps = [
    ["Frames requested",order.items.filter(i=>i.framesRequested).length,order.items.length],
    ["Frames received",order.items.filter(i=>i.framesReceived).length,order.items.length],
    ["Print files ready",photos.filter(i=>i.fileReady || files.includes(i.id)).length,photos.length],
    ["Printed",photos.filter(i=>i.printed).length,photos.length],
  ] as const;
  return <section className="bg-stone-50 p-4 rounded-xl">
    <h3 className="font-semibold">Workshop · {tasks.filter(([id])=>pending.includes(id)).map(([,name])=>name).join(" · ")}</h3>
    <p className="my-2 text-xs text-stone-600">Progress by order line · {order.items.reduce((sum,i)=>sum+i.quantity,0)} units</p>
    <div className="grid grid-cols-2 gap-3">
      {steps.map(([name,n,total])=>total>0 && <div key={name}>
        <div className="flex justify-between gap-1 text-xs">{name}<span>{n}/{total}</span></div>
        <progress className="w-full h-2 accent-[#25372f]" aria-label={name} value={n} max={total}/>
      </div>)}
    </div>
  </section>;
}

const STATUS_FILTERS: Array<{
  key: string;
  label: string;
  match: (status: OrderStatusValue) => boolean;
}> = [
  { key: "ALL", label: "All", match: () => true },
  {
    key: "AWAITING_VERIFICATION",
    label: "To verify",
    match: (s) => s === "AWAITING_VERIFICATION",
  },
  { key: "REVIEW", label: "Needs review", match: () => true },
  { key: "PENDING_PAYMENT", label: "Unpaid", match: s=>s==="PENDING_PAYMENT" },
  { key: "PAID", label: "Paid", match: (s) => s === "PAID" },
  {
    key: "PRODUCTION",
    label: "In production",
    match: (s) => s === "PRINT_READY" || s === "IN_FRAMING" || s === "PACKED",
  },
  {
    key: "DISPATCHED",
    label: "Dispatched",
    match: (s) => s === "DISPATCHED",
  },
  {
    key: "COMPLETED",
    label: "Completed",
    match: (s) => s === "DELIVERED",
  },
  { key: "CANCELLED", label: "Cancelled", match: (s) => s === "CANCELLED" },
];

const STATUS_STYLES: Record<OrderStatusValue, string> = {
  PENDING_PAYMENT: "bg-[#f4ead8] text-[#7a5315] border-[#7a5315]/20",
  AWAITING_VERIFICATION: "bg-[#f4e6e7] text-[var(--accent)] border-[var(--accent)]/25",
  PAID: "bg-[#e7efe9] text-[#1d4e31] border-[#1d4e31]/25",
  PRINT_READY: "bg-[#e9edf4] text-[#28456b] border-[#28456b]/20",
  IN_FRAMING: "bg-[#e9edf4] text-[#28456b] border-[#28456b]/20",
  PACKED: "bg-[#e9edf4] text-[#28456b] border-[#28456b]/20",
  DISPATCHED: "bg-[#ece9e0] text-[#4c463d] border-[#4c463d]/20",
  DELIVERED: "bg-[#e7efe9] text-[#1d4e31] border-[#1d4e31]/25",
  CANCELLED: "bg-[#ece9e0] text-[#7b746a] border-[#7b746a]/20 line-through",
};

const NEXT_STATUS: Partial<Record<OrderStatusValue, OrderStatusValue>> = {
  PAID: "PRINT_READY",
  PRINT_READY: "IN_FRAMING",
  IN_FRAMING: "PACKED",
  PACKED: "DISPATCHED",
  DISPATCHED: "DELIVERED",
};

const fieldClass =
  "w-full min-h-10 border border-[var(--ink)]/20 px-2.5 py-1.5 font-sans-ui text-xs bg-white focus:outline-none focus:border-[var(--ink)]";

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-PK", {
      timeZone: "Asia/Karachi",
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

async function fetchOrders(): Promise<{
  orders?: AdminOrderDTO[]; branding?: Branding;
  error?: string;
}> {
  try {
    const res = await fetch("/api/admin/orders", { cache: "no-store" });
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      orders?: AdminOrderDTO[]; branding?: Branding;
      error?: string;
    };
    if (!res.ok || !body.ok || !body.orders) {
      return { error: body.error || "Could not load orders." };
    }
    return { orders: body.orders, branding: body.branding };
  } catch {
    return { error: "Network error while loading orders." };
  }
}

export default function AdminOrdersPage() {
  return <React.Suspense fallback="Loading orders…"><Orders /></React.Suspense>;
}

function Orders() {
  const params = useSearchParams();
  const filter = params.get("status") || "ALL";
  const selectedOrderId = params.get("order");
  function updateParams(values: Record<string,string|null>) {
    const url = new URL(window.location.href);
    for (const [key,value] of Object.entries(values)) {
      if(value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(null,"",url);
  }

  const task = params.get("task") || "";
  const source = params.get("source") || "";
  const since = params.get("since") || "";
  const until = params.get("until") || "";
  const payment = params.get("payment") || "";
  const [branding,setBranding] = useState<Branding>();
  const [orders, setOrders] = useState<AdminOrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const [search, setSearch] = useState(params.get("q") || "");
  const [busyId, setBusyId] = useState<string | null>(null);


  function setSelectedOrderId(id:string|null) {
    setNotice(null);
    updateParams({order:id});
  }

  const flash = useCallback((tone: "ok" | "error", text: string) => {
    setNotice({ tone, text });
  }, []);

  const loadOrders = useCallback(async () => {
    const result = await fetchOrders();
    if (result.error || !result.orders) {
      setPageError(result.error || "Could not load orders.");
      setLoading(false);
      return;
    }
    setBranding(result.branding);
    setOrders(result.orders);
    setPageError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const result = await fetchOrders();
      if (cancelled) return;
      if (result.error || !result.orders) {
        setPageError(result.error || "Could not load orders.");
        setLoading(false);
        return;
      }
      setBranding(result.branding);
      setOrders(result.orders);
      setLoading(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  const queues = useMemo(()=>orders.map(o=>workshopTasks(o)),[orders]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const f of STATUS_FILTERS) {
      map[f.key] = orders.filter((o) => f.key==="REVIEW" ? o.reviewRequired : f.match(o.status)).length;
    }
    return map;
  }, [orders]);

  const visibleOrders = useMemo(() => {
    const activeFilter =
      STATUS_FILTERS.find((f) => f.key === filter) ?? STATUS_FILTERS[0];
    const q = search.trim().toLowerCase();
    return orders.filter((order,index) => {
      if (task && !queues[index].includes(task)) return false;
      if (filter==="REVIEW" && !order.reviewRequired) return false;
      if (source && (order.partnerSource || "Direct")!==source) return false;
      if (payment && (order.payment?.methodLabel || order.paymentMethod)!==payment) return false;
      if (since || until) {
        const date = new Date(Date.parse(order.createdAt)+5*3600000).toISOString().slice(0,10);
        if ((since && date<since) || (until && date>until)) return false;
      }
      if (!activeFilter.match(order.status)) return false;
      if (!q) return true;
      return (
        order.orderCode.toLowerCase().includes(q) ||
        order.partnerSource?.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.customerPhone.toLowerCase().includes(q) ||
        order.customerEmail.toLowerCase().includes(q) ||
        order.shippingCity.toLowerCase().includes(q)
      );
    });
  }, [orders, filter, search, source, payment, since, until,task,queues]);

  const selected = orders.find(o=>o.id===selectedOrderId);
  const index = visibleOrders.findIndex(o=>o.id===selectedOrderId);
  const drawer = React.useRef<HTMLDialogElement>(null);
  const hasSelection = !!selected;
  useEffect(()=>{
    const dialog = drawer.current;
    if (!dialog || !selectedOrderId || !hasSelection) return;
    dialog.showModal();
    dialog.scrollTop=0;
    return ()=>dialog.close();
  },[selectedOrderId,hasSelection]);

  const patchOrder = async (
    order: AdminOrderDTO,
    payload: Record<string, unknown>,
    successMessage: string
  ) => {
    setBusyId(order.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        order?: AdminOrderDTO;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.order) {
        flash("error", body.error || "Could not update the order.");
        return false;
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === body.order!.id ? body.order! : o))
      );
      flash("ok", successMessage);
      return true;
    } catch {
      flash("error", "Network error while updating the order.");
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const [checked,setChecked] = useState<string[]>([]);
  const batch = visibleOrders.filter(o=>checked.includes(o.id));
  const ticketText = (order: AdminOrderDTO) => {
    const lines = [
      `BAAQI (باقی) — WORKSHOP JOB TICKET`,
      `Order: ${order.orderCode}`,
      `Status: ${ORDER_STATUS_LABELS[order.status] ?? order.status}`,
      `Placed: ${formatDate(order.createdAt)}`,
      `Customer: ${order.customerName} (${order.customerPhone}) <${order.customerEmail}>`,
      `Ship To: ${order.shippingLine1}${
        order.shippingLine2 ? `, ${order.shippingLine2}` : ""
      }, ${order.shippingCity} [${order.shippingTier}]`,
      `Payment: ${order.payment?.methodLabel ?? order.paymentMethod ?? "—"} — PKR ${order.totalPkr.toLocaleString()}`,
      order.paymentVerifiedAt
        ? `Payment verified: ${formatDate(order.paymentVerifiedAt)}${
            order.paymentVerifiedBy ? ` by ${order.paymentVerifiedBy}` : ""
          }`
        : "Payment NOT verified yet",
      order.courierName || order.trackingCode
        ? `Courier: ${order.courierName ?? "—"} · Tracking: ${order.trackingCode ?? "—"}`
        : null,
      `----------------------------------------`,
      ...order.items.map(
        (it, i) =>
          `${i + 1}. [${it.mode === "framed" ? "FRAMED PRINT" : "EMPTY FRAME"}] ${
            it.mouldingName
          }${it.finishTag ? ` (${it.finishTag})` : ""} | ${it.sizeCode} (${it.dimensionsMm}) | ${
            it.orientation
          } | Qty ${it.quantity} | PKR ${it.lineTotalPkr.toLocaleString()}${
            it.uploadedArtworkId ? ` | Artwork upload: ${it.uploadedArtworkId}` : ""
          }`
      ),
      `----------------------------------------`,
      `Subtotal: PKR ${order.subtotalPkr.toLocaleString()} · Shipping: PKR ${order.shippingPkr.toLocaleString()} · Total: PKR ${order.totalPkr.toLocaleString()}`,
      `Printer: Epson EcoTank L18050 (Borderless Min, sRGB 360 DPI)`,
    ].filter((line): line is string => line !== null);

    return lines.join("\n");
  };

  const downloadJobTicket = (selection: AdminOrderDTO | AdminOrderDTO[]) => {
    const list = Array.isArray(selection) ? selection : [selection];
    const blob = new Blob([list.map(ticketText).join("\n\n\f\n")], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = list.length===1 ? list[0].orderCode+"-job-ticket.txt" : "workshop-tickets.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminShell
      heading="Orders"
      description="Review payments, prepare prints and track deliveries."
      actions={
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setPageError(null);
            void loadOrders();
          }}
          className="min-h-11 px-4 border border-[var(--ink)]/20 bg-white font-sans-ui text-sm hover:bg-[var(--stone)]"
        >
          Refresh
        </button>
      }
    >
      {notice && !selected && (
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

      <details className="bg-white border border-black/10 p-4" open={!!task || undefined}>
        <summary className="cursor-pointer font-semibold">Workshop queues · {queues.filter(q=>q.length).length} active orders</summary>
        <p className="my-3 text-xs">An order can need several tasks. Select a queue to see all matching orders.</p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {tasks.map(([id,name])=><button key={id} aria-pressed={task===id}
            className="flex justify-between items-center text-left gap-2 min-h-11 p-3 bg-stone-100 aria-pressed:bg-[#25372f] aria-pressed:text-white"
            onClick={()=>{setSearch("");updateParams({task:task===id?null:id,status:null,q:null,source:null,payment:null,since:null,until:null})}}>
            {name}<strong>{queues.filter(q=>q.includes(id)).length}</strong>
          </button>)}
        </div>
      </details>

      {/* Filters */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 font-sans-ui text-xs">
          {STATUS_FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => updateParams({status:f.key,task:null})}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 min-h-11 px-3 border transition-colors ${
                  active
                    ? "bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]"
                    : "bg-white text-[var(--ink)] border-[var(--ink)]/15 hover:border-[var(--ink)]/40"
                }`}
              >
                {f.label}
                <span
                  className={`tabular-nums px-1.5 py-0.5 text-[10px] ${
                    active ? "bg-[var(--paper)]/20" : "bg-[var(--stone)]"
                  }`}
                >
                  {counts[f.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex-1 min-w-48">
          <span className="sr-only">Search orders</span>
          <input
            type="search"
            value={search}
            onChange={(e) => {setSearch(e.target.value); if(params.has("q")) updateParams({q:null})}}
            placeholder="Search order code, customer, phone, email or city…"
            className="w-full min-h-11 border border-[var(--ink)]/20 px-3 py-2 font-sans-ui text-sm bg-white focus:outline-none focus:border-[var(--ink)]"
          />
        </label>
        {(["source","payment"] as const).map(field=><label key={field}>{field==="source"?"Channel":"Payment method"}
          <select className="block mt-1 border border-black/15 min-h-11 bg-white px-2 max-w-48" value={field==="source"?source:payment} onChange={e=>updateParams({[field]:e.target.value})}>
            <option value="">All</option>
            {Array.from(new Set(orders.map(o=>field==="source" ? o.partnerSource || "Direct" : o.payment?.methodLabel || o.paymentMethod))).map(v=>v && <option key={v}>{v}</option>)}
          </select>
        </label>)}
        <label>From (PKT)<input className="block mt-1 min-h-11 bg-white px-2 border border-black/15" type="date" max={until} value={since} onChange={e=>updateParams({since:e.target.value})}/></label>
        <label>Through<input className="block mt-1 min-h-11 bg-white px-2 border border-black/15" type="date" min={since} value={until} onChange={e=>updateParams({until:e.target.value})}/></label>
        <button className="underline min-h-11 px-2" onClick={()=>{setSearch(""); updateParams({task:null,q:null,status:null,source:null,payment:null,since:null,until:null})}}>Reset</button>
        </div>
      </section>

      {visibleOrders.length>0 && <div className="flex flex-wrap gap-4 items-center">
        <label className="flex items-center gap-2 min-h-10">
          <input type="checkbox" checked={batch.length===visibleOrders.length} onChange={e=>setChecked(e.target.checked ? visibleOrders.map(o=>o.id) : [])}/>
          Select all {visibleOrders.length} results
        </label>
        {batch.length>0 && <OrderDocuments branding={branding} orders={batch}/>}
        {batch.length>0 && <button className="underline min-h-10" onClick={()=>downloadJobTicket(batch)}>Download job tickets ({batch.length})</button>}
      </div>}

      {pageError && (
        <div
          role="alert"
          className="bg-white border border-[var(--accent)]/25 p-6 font-sans-ui text-sm space-y-3"
        >
          <p className="text-[var(--accent)] font-medium">{pageError}</p>
          <button
            type="button"
            onClick={() => {
              setPageError(null);
              setLoading(true);
              void loadOrders();
            }}
            className="min-h-11 px-4 bg-[var(--ink)] text-[var(--paper)] text-sm"
          >
            Try again
          </button>
        </div>
      )}

      {loading && orders.length === 0 && !pageError && (
        <p className="font-sans-ui text-sm text-[var(--ink-soft)]">
          Loading orders…
        </p>
      )}

      {!loading && !pageError && orders.length === 0 && (
        <div className="bg-white border border-[var(--ink)]/10 p-10 text-center space-y-3">
          <p className="text-2xl font-bold text-[var(--ink-soft)]">
            No orders yet
          </p>
          <p className="font-sans-ui text-sm text-[var(--ink-soft)]">
            Orders placed in the Studio checkout will appear here for payment
            verification and production.
          </p>
        </div>
      )}

      {orders.length > 0 && visibleOrders.length === 0 && (
        <p className="font-sans-ui text-sm text-[var(--ink-soft)] bg-white border border-[var(--ink)]/10 p-5">
          No orders match this filter.
        </p>
      )}

      {selectedOrderId && !selected && !loading && !pageError && <p role="alert">Order unavailable. <button className="underline" onClick={()=>setSelectedOrderId(null)}>Dismiss</button></p>}
      {selected && (
        <dialog ref={drawer} aria-label={"Order "+selected.orderCode} className="order-drawer"
          onCancel={e=>{e.preventDefault(); if(!busyId) setSelectedOrderId(null)}}>
          <div className="sticky top-0 z-10 bg-white border-b border-black/10 p-3">
            <div className="flex items-center gap-2">
              <button className="min-h-11 px-2 disabled:opacity-40" disabled={!!busyId || index<=0} onClick={()=>setSelectedOrderId(visibleOrders[index-1].id)}>← Previous</button>
              <span className="text-xs">{index>=0 ? (index+1)+" / "+visibleOrders.length : "Outside queue"}</span>
              <button className="min-h-11 px-2 disabled:opacity-40" disabled={!!busyId || index<0 || index===visibleOrders.length-1} onClick={()=>setSelectedOrderId(visibleOrders[index+1].id)}>Next →</button>
              <button className="ml-auto p-2 min-h-11" disabled={!!busyId} onClick={()=>setSelectedOrderId(null)}>Close</button>
            </div>
            {notice && <p role={notice.tone==="error"?"alert":"status"} className={notice.tone==="error"?"text-red-800":"text-green-800"}>{notice.text}</p>}
          </div>
                <OrderDetail
                  key={`${selected.id}:${selected.status}:${selected.courierName ?? ""}:${selected.trackingCode ?? ""}`}
                  branding={branding}
                  order={selected}
                  busy={busyId === selected.id}
                  onPatch={patchOrder}
                  onDownloadTicket={downloadJobTicket}
                />
        </dialog>
      )}
      {visibleOrders.length > 0 && (
        <>
          <div className="hidden md:block overflow-x-auto border border-[var(--ink)]/10 bg-white">
            <table className="w-full text-left font-sans-ui text-xs">
              <thead className="bg-[var(--paper)] text-[10px] uppercase tracking-[0.12em] text-[var(--ink-soft)]">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleOrders.map((order) => (
                  <tr
                    key={order.id}
                    className={`border-t border-[var(--ink)]/10 ${
                      selectedOrderId === order.id ? "bg-[var(--stone)]/50" : ""
                    }`}
                  >
                    <td className="px-4 py-4 font-semibold"><input type="checkbox" className="mr-2" aria-label={"Select "+order.orderCode} checked={checked.includes(order.id)} onChange={e=>setChecked(e.target.checked ? [...checked,order.id] : checked.filter(id=>id!==order.id))}/>{order.orderCode}{order.partnerSource && " · Yarrow"}{order.reviewRequired && " · Review"}</td>
                    <td className="px-4 py-4">
                      <span className={`inline-block px-2 py-1 border ${STATUS_STYLES[order.status]}`}>
                        {ORDER_STATUS_LABELS[order.status] ?? order.status}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-medium">{order.customerName}</p>
                      <p className="text-[11px] text-[var(--ink-soft)]">{order.customerPhone}</p>
                    </td>
                    <td className="px-4 py-4">
                      {order.items[0]?.artworkUrl && order.items[0].printSnapshot && <div className="float-left mr-2 w-9 h-11">
                        <BagPhoto src={order.items[0].artworkUrl} composition={order.items[0].printSnapshot.composition} alt="Artwork preview"/>
                      </div>}
                      <p>{order.items.reduce((sum, item) => sum + item.quantity, 0)} items</p>
                      <p className="max-w-48 truncate text-[11px] text-[var(--ink-soft)]">
                        {order.items.map((item) => item.mouldingName).join(", ") || "—"}
                      </p>
                    </td>
                    <td className="px-4 py-4 tabular-nums font-semibold">PKR {order.totalPkr.toLocaleString()}</td>
                    <td className="px-4 py-4 text-[var(--ink-soft)]">{formatDate(order.createdAt)}</td>
                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedOrderId(order.id)
                        }
                        className="min-h-10 px-3 border border-[var(--ink)]/20 bg-white font-medium hover:border-[var(--ink)]/50"
                      >
                        {selectedOrderId === order.id ? "Close" : "View order"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3">
            {visibleOrders.map((order) => (
              <article key={order.id} className="bg-white border border-[var(--ink)]/10 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-sans-ui text-sm font-semibold"><input type="checkbox" className="mr-2" aria-label={"Select "+order.orderCode} checked={checked.includes(order.id)} onChange={e=>setChecked(e.target.checked ? [...checked,order.id] : checked.filter(id=>id!==order.id))}/>{order.orderCode}{order.partnerSource && " · Yarrow"}{order.reviewRequired && " · Review"}</p>
                    <p className="font-sans-ui text-xs text-[var(--ink-soft)]">{order.customerName}</p>
                  </div>
                  <span className={`px-2 py-1 border font-sans-ui text-[10px] ${STATUS_STYLES[order.status]}`}>
                    {ORDER_STATUS_LABELS[order.status] ?? order.status}
                  </span>
                </div>
                <p className="font-sans-ui text-xs">
                  {order.items.reduce((sum, item) => sum + item.quantity, 0)} items · PKR {order.totalPkr.toLocaleString()}
                </p>
                <p className="font-sans-ui text-[11px] text-[var(--ink-soft)]">{formatDate(order.createdAt)}</p>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedOrderId(order.id)
                  }
                  className="w-full min-h-11 border border-[var(--ink)]/20 font-sans-ui text-xs font-medium"
                >
                  {selectedOrderId === order.id ? "Close detail" : "View order"}
                </button>
              </article>
            ))}
          </div>
        </>
      )}
    </AdminShell>
  );
}

function OrderDetail({
  branding,
  order,
  busy,
  onPatch,
  onDownloadTicket,
}: {
  branding?: Branding;
  order: AdminOrderDTO;
  busy: boolean;
  onPatch: (
    order: AdminOrderDTO,
    payload: Record<string, unknown>,
    successMessage: string
  ) => Promise<boolean>;
  onDownloadTicket: (order: AdminOrderDTO) => void;
}) {
  const [courier, setCourier] = useState(order.courierName ?? "");
  const [tracking, setTracking] = useState(order.trackingCode ?? "");
  const [detailError, setDetailError] = useState<string | null>(null);
  const next = NEXT_STATUS[order.status];
  const awaiting = !order.partnerSource && order.status === "AWAITING_VERIFICATION";
  const showShipping =
    next === "DISPATCHED" ||
    order.status === "DISPATCHED" ||
    order.status === "DELIVERED";
  const shippingDirty =
    courier.trim() !== (order.courierName ?? "") ||
    tracking.trim() !== (order.trackingCode ?? "");

  const runMutation = (
    payload: Record<string, unknown>,
    successMessage: string
  ) => {
    setDetailError(null);
    void onPatch(order, payload, successMessage).then((ok) => {
      if (!ok) {
        setDetailError("Could not update the order. Please try again.");
      }
    });
  };

  const [proofs, setProofs] = useState<string[]>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const active = !!order.paymentVerifiedAt && ["PAID","PRINT_READY"].includes(order.status);
  const blocked = order.reviewRequired ? "Review all flagged prints before starting work."
    : next === "PRINT_READY" && order.items.some(i => i.mode === "framed" && !i.fileReady && !files.includes(i.id))
      ? "Download each print file before continuing."
    : next === "IN_FRAMING" && order.items.some(i => !i.framesReceived || (i.mode === "framed" && !i.printed))
      ? "Confirm frame receipt and printing for every item." : null;
  const fileUrl = (id: string) => "/api/admin/orders/" + order.id + "/prints/" + id;
  function save(blob: Blob, name: string) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  async function download(id: string) {
    setExporting(true);
    setDetailError(null);
    try {
      const res = await fetch(fileUrl(id), { method: "POST" });
      if (!res.ok || res.headers.get("content-type") !== "image/png") throw new Error();
      save(await res.blob(), order.orderCode + "-" + id + ".png");
      setFiles(prev => [...prev, id]);
    } catch {
      setDetailError("Print unavailable. Check the saved composition and original file.");
    } finally { setExporting(false); }
  }
  function frameRequest() {
    const rows = order.items.map(i => [slotLabel(i.printSnapshot?.composition.wall), i.quantity + " × " + i.mouldingName, i.finishTag,
      i.sizeCode, "Opening " + i.dimensionsMm, i.orientation].filter(Boolean).join(" · "));
    save(new Blob([[order.orderCode, ...rows].join("\n")], {type:"text/plain"}), order.orderCode + "-frames.txt");
  }
  const nextLabel =
    next === "PRINT_READY"
      ? "Start print"
      : next === "IN_FRAMING"
        ? "Move to framing"
        : next === "PACKED"
          ? "Mark packed"
          : next === "DISPATCHED"
            ? "Mark dispatched"
            : next === "DELIVERED"
              ? "Mark delivered"
              : null;

  return (
    <article className="bg-white border border-[var(--ink)]/15 p-5 md:p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold">{order.orderCode}{order.partnerSource && " · Yarrow"}{order.reviewRequired && " · Review"}</h2>
            <span className={`px-2.5 py-1 font-sans-ui text-[11px] border ${STATUS_STYLES[order.status]}`}>
              {ORDER_STATUS_LABELS[order.status] ?? order.status}
            </span>
          </div>
          <p className="font-sans-ui text-xs text-[var(--ink-soft)]">
            {formatDate(order.createdAt)} · PKR {order.totalPkr.toLocaleString()}
          </p>
        </div>
        <CopyValue label="order ID" value={order.orderCode} />
      </div>

      <OrderDocuments branding={branding} orders={[order]} shippingDirty={shippingDirty}/>
      <WorkshopProgress order={order} files={files}/>
      <details className="border border-black/10 p-4 rounded-lg">
        <summary className="cursor-pointer font-semibold">Order history · {order.history.length} events</summary>
        <ol className="mt-3 space-y-3 text-sm">
          {order.history.map((event,i)=><li key={i} className="border-l-2 border-stone-300 pl-3">
            <p>{event.label}</p>
            <time className="text-xs text-stone-600" dateTime={event.at}>{formatDate(event.at)}{event.actor && " · "+event.actor}</time>
          </li>)}
        </ol>
      </details>
      {detailError && (
        <p role="alert" className="font-sans-ui text-sm px-4 py-3 border border-[var(--accent)]/25 bg-[var(--accent)]/5 text-[var(--accent)]">
          {detailError}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 font-sans-ui text-xs space-y-1 border border-[var(--ink)]/10 p-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)] mb-2">
            Customer &amp; delivery
          </h3>
          <p className="font-semibold text-sm">{order.customerName}</p>
          <p>{order.customerPhone} <CopyValue label="phone" value={order.customerPhone}/></p>
          <p className="break-all">{order.customerEmail}</p>
          <p className="pt-2">{order.shippingLine1}{order.shippingLine2 ? `, ${order.shippingLine2}` : ""}</p>
          <p>{order.shippingCity} · {order.shippingTier}</p>
          <CopyValue label="address" value={[order.shippingLine1,order.shippingLine2,order.shippingCity].filter(Boolean).join(", ")}/>
        </div>

        <div className="lg:col-span-8 space-y-2">
          <h3 className="font-sans-ui text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)]">
            Items ({order.items.reduce((sum, item) => sum + item.quantity, 0)})
          </h3>
          {!order.partnerSource && <OrderGuides code={order.orderCode} items={order.items} workshop={guide =>
            <Hardware key={guide.id + guide.items[0].printSnapshot?.hardware?.verifiedAt} guide={guide}
              enabled={!!order.paymentVerifiedAt && !order.reviewRequired && order.status !== "CANCELLED" &&
                guide.items.every(line => order.items.find(i => i.id === line.id)?.framesReceived)}
              save={hardware => runMutation({action:"verify_mounts",hardware},"Hanging guide updated.")} />
          } />}
          {active && !order.reviewRequired && <button className="text-xs underline" onClick={frameRequest}>
            Download frame specifications without customer details
          </button>}
          {order.items.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-3 border border-[var(--ink)]/10 p-3 font-sans-ui text-xs">
              {active && item.quality ? (
                <img className="w-20 max-h-32 object-contain" src={fileUrl(item.id)} alt="Print proof"
                  onLoad={() => setProofs(p => [...p,item.id])}
                  onError={() => setDetailError("Print proof unavailable. Check original file.")} />
              ) : item.artworkUrl && item.printSnapshot && (
                <div className="flex w-16 h-20 shrink-0 items-center justify-center bg-[var(--stone)] p-1">
                  <BagPhoto src={item.artworkUrl} composition={item.printSnapshot.composition}
                    alt={`Print crop for ${item.mouldingName}`} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                {item.printSnapshot?.composition.wall && <p className="text-xs font-semibold text-[var(--accent)]">
                  {slotLabel(item.printSnapshot.composition.wall)} · Wall position {item.printSnapshot.composition.wall.x}, {item.printSnapshot.composition.wall.y} mm from top left
                </p>}
                <p className="font-medium">{item.mouldingName}{item.finishTag ? ` · ${item.finishTag}` : ""}</p>
                <p className="text-[11px] text-[var(--ink-soft)]">
                  {item.sizeCode} ({item.dimensionsMm}) · {item.orientation} · Qty {item.quantity}
                </p>
                {item.mode === "framed" && (
                  <p className="mt-1 text-[11px] text-[var(--accent)]">
                    {item.quality ? item.quality.ppi + " PPI · " + (item.quality.fit ? "Fit with white margins" : "Saved crop") : "Composition unavailable"}
                    {item.reviewedBy && " · Approved by " + item.reviewedBy}
                  </p>
                )}
                {active && <fieldset disabled={busy || exporting} className="mt-2 flex flex-wrap gap-2 [&_button]:underline disabled:opacity-60">
                  {item.needsReview && item.quality && <button disabled={!proofs.includes(item.id)}
                    onClick={() => window.confirm("Have you checked the proof and confirmed customer acceptance of the crop and print quality?") &&
                      runMutation({action:"approve_print",itemId:item.id},"Print review recorded.")}>Approve print</button>}
                  {!order.reviewRequired && <>
                    {item.framesReceived ? "Frames received" :
                      <button onClick={() => runMutation({action:item.framesRequested ? "receive_frames" : "request_frames",itemId:item.id},"Frame progress saved.")}>
                        {item.framesRequested ? "Confirm frames received" : "Mark frames requested"}
                      </button>}
                    {item.mode === "framed" && <>
                      <button onClick={() => download(item.id)}>Download 360 DPI PNG</button>
                      {item.printed ? "Printed" : (item.fileReady || files.includes(item.id)) &&
                        <button onClick={() => runMutation({action:"mark_printed",itemId:item.id},"Printing confirmed.")}>Confirm printed</button>}
                    </>}
                  </>}
                </fieldset>}
              </div>
              <span className="shrink-0 font-semibold tabular-nums">PKR {item.lineTotalPkr.toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 border border-[var(--ink)]/10 p-4">
        <div className="md:col-span-5 font-sans-ui text-xs space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)]">Payment</h3>
          <p><span className="text-[var(--ink-soft)]">Method:</span> <strong>{order.payment?.methodLabel ?? order.paymentMethod ?? "Bank / Raast"}</strong></p>
          <p><span className="text-[var(--ink-soft)]">Amount:</span> <strong>PKR {(order.payment?.amountPkr ?? order.totalPkr).toLocaleString()}</strong></p>
          {order.paymentVerifiedAt && (
            <p className="text-[var(--ink-soft)]">Verified {formatDate(order.paymentVerifiedAt)}{order.paymentVerifiedBy ? ` · ${order.paymentVerifiedBy}` : ""}</p>
          )}
        </div>
        <div className="md:col-span-7">
          {order.proofUrl ? (
            <a href={order.proofUrl} target="_blank" rel="noreferrer" className="block max-w-sm border border-[var(--ink)]/10 overflow-hidden">
              <img src={order.proofUrl} alt={`Payment screenshot for ${order.orderCode}`} className="w-full max-h-[280px] object-contain bg-[var(--stone)]/50" />
            </a>
          ) : (
            <p className="font-sans-ui text-xs text-[var(--ink-soft)] border border-dashed border-[var(--ink)]/20 p-5">No payment screenshot uploaded.</p>
          )}
        </div>
      </div>

      {awaiting && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              runMutation(
                { action: "verify_payment" },
                `Payment verified for ${order.orderCode} — moved to Paid.`
              );
            }}
            className="min-h-11 px-4 bg-[#1d4e31] text-white font-sans-ui text-sm font-medium disabled:opacity-50"
          >
            {busy ? "Saving…" : "Verify payment"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const ok = window.confirm(`Reject the payment screenshot for ${order.orderCode}? The order returns to Pending Payment so the customer can re-upload.`);
              if (!ok) return;
              runMutation(
                { action: "reject_payment" },
                `Payment rejected for ${order.orderCode} — returned to Pending Payment.`
              );
            }}
            className="min-h-11 px-4 border border-[var(--accent)]/40 text-[var(--accent)] font-sans-ui text-sm font-medium disabled:opacity-50"
          >
            Reject screenshot
          </button>
        </div>
      )}

      {!order.partnerSource && order.status === "PENDING_PAYMENT" && !order.proofUrl && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const ok = window.confirm(`Mark ${order.orderCode} as paid without a screenshot? Only do this if you confirmed the transfer.`);
            if (!ok) return;
            runMutation(
              { action: "verify_payment" },
              `Payment verified for ${order.orderCode} — moved to Paid.`
            );
          }}
          className="min-h-11 px-4 border border-[var(--ink)]/25 font-sans-ui text-sm font-medium disabled:opacity-50"
        >
          Mark paid manually
        </button>
      )}

      {showShipping && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[var(--ink)]/10 pt-4">
          <label className="font-sans-ui text-[11px] font-medium text-[var(--ink-soft)]">
            Courier
            <input value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="TCS, PostEx, In-House Rider…" className={`${fieldClass} mt-1`} />
          </label>
          <label className="font-sans-ui text-[11px] font-medium text-[var(--ink-soft)]">
            Tracking number
            <input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="Tracking / CN number" className={`${fieldClass} mt-1`} />
          </label>
          {showShipping && (
            <button
              type="button"
              disabled={busy || !shippingDirty || !tracking.trim() || !courier.trim()}
              onClick={() =>
                runMutation(
                  { action: "set_shipping", courierName: courier.trim(), trackingCode: tracking.trim() },
                  `Courier details saved for ${order.orderCode}.`
                )
              }
              className="sm:col-span-2 min-h-10 px-4 border border-[var(--ink)]/25 bg-white font-sans-ui text-xs font-medium disabled:opacity-40"
            >
              Save courier &amp; tracking
            </button>
          )}
        </div>
      )}

      {next && blocked && <p className="text-sm" role="status">{blocked}</p>}
      {next && nextLabel && !blocked && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setDetailError(null);
            if (next === "DISPATCHED" && (!courier.trim() || !tracking.trim())) {
              setDetailError("Courier and tracking number are required before dispatch.");
              return;
            }
            runMutation(
              next === "DISPATCHED"
                ? { action: "set_status", status: next, courierName: courier.trim(), trackingCode: tracking.trim() }
                : { action: "set_status", status: next },
              `${order.orderCode} moved to ${ORDER_STATUS_LABELS[next]}.`
            );
          }}
          className="min-h-11 px-4 bg-[var(--accent)] text-[var(--paper)] font-sans-ui text-sm font-medium disabled:opacity-50"
        >
          {busy ? "Saving…" : nextLabel}
        </button>
      )}

      <button
        type="button"
        onClick={() => onDownloadTicket(order)}
        className="min-h-10 px-3 border border-[var(--ink)]/20 font-sans-ui text-xs font-medium"
      >
        Job ticket
      </button>
    </article>
  );
}

function CopyValue({label,value}:{label:string;value:string}) {
  const [message,setMessage] = useState("");
  return <button type="button" className="min-h-10 underline text-xs px-1" aria-live="polite" onClick={async()=>{
    try { await navigator.clipboard.writeText(value); setMessage("Copied"); }
    catch { setMessage("Copy failed"); }
    setTimeout(()=>setMessage(""),1800);
  }}>{message || "Copy "+label}</button>;
}
