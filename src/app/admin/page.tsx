"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import AdminShell from "@/components/admin/AdminShell";
import LaunchChecklist from "@/components/admin/LaunchChecklist";

import { ORDER_STATUS_LABELS, type AdminOrderDTO } from "@/lib/order-types";
import type { Report } from "@/lib/partner-report";

type Recent = Pick<AdminOrderDTO,"id"|"orderCode"|"customerName"|"status"|"totalPkr"|"createdAt">;

interface Counts {
  outOfStock: number;
  totalOrders: number;
  awaitingVerification: number;
  paidOrders: number;
  inProduction: number;
  dispatched: number;
  mouldingCount: number;
  mediaCount: number;
  sampleCount: number;
}

export default function AdminDashboardPage() {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [week,setWeek] = useState<{today:number; totals:number[]; best:[string,number][]}>();
  const [recent,setRecent] = useState<Recent[]>([]);
  const [error,setError] = useState(false);
  const [days,setDays] = useState("7");
  const [sales,setSales] = useState<{days:string; stats?:Report["summary"]}>();
  const [revision,retry] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    fetch("/api/admin/overview",{signal:controller.signal,cache:"no-store"})
      .then(async res=>{
        if(!res.ok) throw Error();
        const data = await res.json();
        if(!data.ok) throw Error();
        setCounts(data.counts);
        setRecent(data.recent);
        setWeek(data.week);
        setError(false);
      }).catch(()=>{if(!controller.signal.aborted) setError(true)});
    return ()=>controller.abort();
  },[revision]);
  useEffect(()=>{
    const controller = new AbortController();
    fetch("/api/admin/analytics?mode=live&stage=all&page=1&days="+days,{signal:controller.signal,cache:"no-store"})
      .then(async res=>{
        if(!res.ok) throw Error();
        const report:Report = await res.json();
        setSales({days,stats:report.summary});
      }).catch(()=>{if(!controller.signal.aborted) setSales({days})});
    return ()=>controller.abort();
  },[days,revision]);
  const stats = days===sales?.days ? sales.stats : undefined;
  const money = (n:number) => "PKR "+Math.round(n).toLocaleString("en-US");
  const daily = week?.totals.slice(7) || [];
  const sum = (values:number[])=>values.reduce((a,b)=>a+b,0);
  const cards = [
    ["Awaiting verification",counts?.awaitingVerification,"/admin/orders?status=AWAITING_VERIFICATION"],
    ["Ready for production",counts?.paidOrders,"/admin/orders?status=PAID"],
    ["In production",counts?.inProduction,"/admin/orders?status=PRODUCTION"],
    ["Out of stock",counts?.outOfStock,"/admin/inventory?stock=out"],
  ] as const;

  return <AdminShell heading="Dashboard" actions={<Link href="/admin/orders?status=REVIEW" className="rounded-lg border border-black/15 px-4 py-3 bg-white">Review flagged prints →</Link>}>
    <LaunchChecklist />
    {(error || (sales?.days===days && !stats)) && <p role="alert">Some dashboard data is unavailable. <button className="underline" onClick={()=>retry(n=>n+1)}>Retry</button></p>}
    <section>
      <h2 className="text-lg font-bold mb-3">Work queue</h2>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {cards.map(([label,count,href],i)=><Link key={href} href={href}
          className={"border border-black/10 rounded-xl p-4 sm:p-5 hover:shadow-md transition-shadow "+(i===0 && count ? "bg-[#25372f] text-white":"bg-white")}>
          <span className="float-right" aria-hidden>↗</span>{label}
          <strong className="block mt-3 text-3xl tabular-nums">{count ?? "—"}</strong>
        </Link>)}
      </div>
    </section>
    <section className="rounded-xl border border-black/10 bg-white p-5">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-lg font-bold"><Link href="/admin/analytics">Tracked sessions ↗</Link></h2>
        <select aria-label="Sales period" className="border border-black/15 p-2" value={days} onChange={e=>setDays(e.target.value)}>
          {[7,30,90].map(n=><option value={n} key={n}>Last {n} days</option>)}
        </select>
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {[
          ["Gross revenue",stats && money(stats.revenue)],
          ["Verified orders",stats?.orders],
          ["Paid conversion",stats?.sessions ? (100*stats.paid/stats.sessions).toFixed(1)+"%":null],
          ["Average order",stats?.orders ? money(stats.revenue/stats.orders):null],
        ].map(([label,value])=><div key={label}><span className="text-stone-600">{label}</span><strong className="block text-xl mt-1">{value ?? "—"}</strong></div>)}
      </div>
    </section>
    {week && <section className="grid xl:grid-cols-5 gap-4">
      <div className="xl:col-span-3 rounded-xl border border-black/10 bg-white p-5">
        <h2 className="text-lg font-bold">Verified revenue · 7 days</h2>
        <p className="mt-1">{money(sum(daily))} <span className="text-stone-600"> · Previous 7 days {money(sum(week.totals.slice(0,7)))}</span></p>
        <div className="flex gap-2 mt-5">
          {daily.map((amount,i)=>{
            const label=new Date(week.today-(6-i)*86400000).toLocaleDateString("en-GB",{weekday:"short",timeZone:"Asia/Karachi"});
            return <div key={i} className="flex-1 min-w-0 text-center text-xs" title={money(amount)}>
              <div className="flex items-end h-24 bg-stone-50">
                <div className="w-full rounded-t bg-[#486853]" style={{height:100*amount/Math.max(1,...daily)+"%"}}/>
              </div>
              <p className="mt-2">{label}<span className="sr-only"> {money(amount)}</span></p>
            </div>
          })}
        </div>
      </div>
      <div className="xl:col-span-2 rounded-xl border border-black/10 bg-white p-5">
        <h2 className="text-lg font-bold mb-2">Top frames · 7 days</h2>
        {week.best.map(([name,n])=><p key={name} className="flex justify-between gap-2 py-2 border-b border-black/10"><span>{name}</span><strong>{n} sold</strong></p>)}
        {!week.best.length && <p>No verified sales this week.</p>}
      </div>
    </section>}
    <section>
      <div className="flex justify-between items-center mb-3"><h2 className="text-lg font-bold">Recent orders</h2><Link href="/admin/orders">View all →</Link></div>
      <div className="bg-white rounded-xl border border-black/10 divide-y divide-black/10">
        {recent.map(o=><Link key={o.id} href={"/admin/orders?order="+encodeURIComponent(o.id)} className="grid sm:grid-cols-3 gap-2 p-4 hover:bg-stone-50">
          <div><strong>{o.orderCode}</strong><p className="text-stone-600 break-words">{o.customerName}</p></div>
          <div>{ORDER_STATUS_LABELS[o.status]}<p className="text-stone-600">{new Date(o.createdAt).toLocaleDateString("en-GB")}</p></div>
          <strong className="sm:text-right">{money(o.totalPkr)}　→</strong>
        </Link>)}
        {!recent.length && <p className="p-5">{counts ? "No orders yet." : error ? "Orders unavailable." : "Loading orders…"}</p>}
      </div>
    </section>
  </AdminShell>;
}
