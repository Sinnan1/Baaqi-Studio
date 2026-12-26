"use client";

import { slotLabel } from "@/lib/sets/line";
import type { Branding } from "@/lib/studio-settings";
import { createRoot } from "react-dom/client";
import { useState } from "react";
import type { AdminOrderDTO } from "@/lib/order-types";

const money = (amount:number) => "PKR "+amount.toLocaleString("en-PK");
type Format = "invoice" | "label";

function DocumentPage({order,format,branding}:{order:AdminOrderDTO;format:Format;branding?:Branding}) {
  const brand = branding?.invoice;
  const business = branding?.business;
  const address = [order.shippingLine1,order.shippingLine2,order.shippingCity].filter(Boolean).join(", ");
  const adjustment = order.totalPkr-order.subtotalPkr-order.shippingPkr;
  const date = new Date(order.createdAt).toLocaleDateString("en-GB",{dateStyle:"medium",timeZone:"Asia/Karachi"});
  if (format==="label") return <article className="label">
    <header><b>{business?.name || "BAAQI"}</b><strong>{order.orderCode}</strong></header>
    <section>
      <small>SHIP TO</small>
      <h1>{order.customerName}</h1>
      <p>{address}</p>
      <strong>{order.customerPhone}</strong>
    </section>
    <footer>
      <small>COURIER</small>
      <p>{order.courierName || "_________________"}</p>
      <small>TRACKING NUMBER</small>
      <p>{order.trackingCode || "_________________"}</p>
      <hr/>FRAGILE · HANDLE WITH CARE
    </footer>
  </article>;
  return <article>
    <header style={{color:brand?.accent}}>
      <b>{brand?.logo && <img src={brand.logo} alt="" style={{display:"block",maxWidth:160,maxHeight:56,marginBottom:6}}/>}{brand?.wordmark || "BAAQI"}</b>
      <strong>INVOICE · {order.orderCode}</strong>
    </header>
    {business && <p>{[business.name,business.address,business.email,business.whatsapp].filter(Boolean).join(" · ")}</p>}
    <section className="columns">
      <div><small>BILL &amp; SHIP TO</small><h2>{order.customerName}</h2>{address}<p>{order.customerPhone}</p></div>
      <div><small>ORDER DATE</small><p>{date}</p>
        <strong>{order.status==="CANCELLED" ? "Cancelled" : order.paymentVerifiedAt ? "Paid" : "Payment unverified"}</strong>
        <p>{order.payment?.methodLabel || order.paymentMethod}</p>
      </div>
    </section>
    <table>
      <thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead>
      <tbody>{order.items.map(i=><tr key={i.id}>
        <td>{i.printSnapshot?.composition.wall && <div>{slotLabel(i.printSnapshot.composition.wall)} · x {i.printSnapshot.composition.wall.x} y {i.printSnapshot.composition.wall.y} mm</div>}<strong>{i.mouldingName}</strong><br/>{[i.finishTag,i.sizeCode,i.orientation,i.mode==="framed"?"Framed print":"Empty frame"].filter(Boolean).join(" · ")}</td>
        <td>{i.quantity}</td><td>{money(i.unitPricePkr)}</td><td>{money(i.lineTotalPkr)}</td>
      </tr>)}</tbody>
    </table>
    <footer>
      <p>Subtotal <span>{money(order.subtotalPkr)}</span></p>
      {adjustment!==0 && <p>{adjustment<0?"Discount":"Adjustment"} <span>{money(adjustment)}</span></p>}
      <p>Shipping <span>{money(order.shippingPkr)}</span></p>
      <hr/><h2 style={{color:brand?.accent}}>Total <span>{money(order.totalPkr)}</span></h2>
    </footer>
    {brand?.footer && <p style={{marginTop:32,whiteSpace:"pre-line"}}>{brand.footer}</p>}
  </article>;
}

function preview(orders:AdminOrderDTO[], format:Format, branding?:Branding) {
  const win = window.open("", "_blank");
  if (!win) return false;
  win.opener = null;
  win.document.title = "BAAQI "+format+" "+(orders.length===1 ? orders[0].orderCode : orders.length+" orders");
  win.document.documentElement.lang = "en";
  const style = win.document.createElement("style");
  style.textContent = `
    @page { size: ${format==="label"?"4in 6in":"A4"}; margin: ${format==="label"?"0.2in":"16mm"}; }
    * { box-sizing:border-box }
    body { background:#eee; color:#17251e; margin:0; font:14px/1.45 Arial,sans-serif }
    nav { position:sticky;top:0;background:#25372f;color:white;padding:12px;text-align:center }
    button { padding:10px 18px;margin-left:16px;cursor:pointer }
    article { background:white; margin:20px auto; width:210mm; padding:16mm; overflow-wrap:anywhere }
    article + article { break-before:page }
    header,.columns { display:flex; justify-content:space-between;gap:18px }
    header { border-bottom:2px solid;padding-bottom:16px;align-items:center }
    b { letter-spacing:.21em;font-size:20px }
    small { letter-spacing:.12em;font-weight:bold }
    section { margin:30px 0 }
    .columns div:first-child { max-width:60% }
    .columns div:last-child { text-align:right }
    h1,h2,p { margin:6px 0 }
    table { border-collapse:collapse;width:100%;font-size:13px }
    th,td { padding:12px 6px;border-bottom:1px solid #aaa;text-align:right }
    th:first-child,td:first-child { text-align:left;width:45% }
    tr,footer { break-inside:avoid }
    footer { width:55%;margin:24px 0 0 auto }
    span { float:right }
    .label { width:4in;min-height:6in;padding:.2in;display:flex;flex-direction:column;color:black }
    .label section { font-size:18px;margin:18px 0 }
    .label h1 { font-size:22px }
    .label footer { width:100%;margin-top:auto;font-weight:bold }
    @media print {
      body { background:white;color:black }
      nav { display:none }
      article,.label { padding:0;width:auto;margin:0;min-height:0 }
      .label { min-height:5.5in }
    }
  `;
  win.document.head.appendChild(style);
  const root = win.document.createElement("main");
  win.document.body.appendChild(root);
  createRoot(root).render(<>
    <nav>{format==="label"?"4 × 6 in · Address labels":"A4 · Invoices"} · {orders.length}
      <button onClick={()=>win.print()}>Print / Save PDF</button>
    </nav>
    {orders.map(order=><DocumentPage branding={branding} key={order.id} order={order} format={format}/>)}
  </>);
  return true;
}

export default function OrderDocuments({orders,branding,shippingDirty=false}:{branding?:Branding;orders:AdminOrderDTO[];shippingDirty?:boolean}) {
  const [error,setError] = useState(false);
  const eligible = orders.filter(o=>o.paymentVerifiedAt && !o.reviewRequired && ["PACKED","DISPATCHED","DELIVERED"].includes(o.status));
  const open = (format:Format)=>setError(!preview(format==="label"?eligible:orders,format,branding));
  return <div className="flex flex-wrap items-center gap-2 text-sm">
    <button className="border border-black/20 min-h-11 px-3" onClick={()=>open("invoice")}>Print invoice{orders.length>1?"s ("+orders.length+")":""}</button>
    <button className="border border-black/20 min-h-11 px-3 disabled:opacity-50" disabled={!eligible.length || shippingDirty} onClick={()=>open("label")}>
      Shipping label{orders.length>1?"s ("+eligible.length+")":""}
    </button>
    {shippingDirty ? <small>Save shipping details first.</small> : eligible.length<orders.length && <small>Labels require verified, reviewed orders at packing or later.</small>}
    {error && <span role="alert">Allow pop-ups for print previews.</span>}
  </div>;
}
