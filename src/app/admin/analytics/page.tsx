"use client";

import { useEffect, useState } from "react";
import type { SalesReport } from "@/lib/admin-sales";
import AdminShell from "@/components/admin/AdminShell";
import type { Report } from "@/lib/partner-report";

const stages: Record<string,string> = {
  all:"All journeys", inactive:"Possibly abandoned", unpaid:"Order unpaid", paid:"Paid",
  sandbox:"Sandbox paid", active:"In checkout", browsing:"Browsing",
};
const money = (n:number) => "PKR " + n.toLocaleString("en-US");
const conversion = (n:number,total:number) => total ? (100*n/total).toFixed(1)+"%" : "—";
const date = new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Karachi",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit"});
const time = (s:string) => date.format(new Date(s));
const control = "min-h-11 max-w-full border border-black/20 bg-white px-3 text-sm disabled:opacity-40";
const panel = "border border-black/10 bg-white p-5 sm:p-6";
const muted = "text-xs text-[var(--ink-soft)]";
const heading = "text-xl font-bold";

type Journey = Report["journeys"][number];
const actions:Record<string,string> = {
  frame_opened:"Opened framing", preview_ready:"Viewed frame preview", moulding_selected:"Changed frame",
  size_selected:"Changed size", cart_added:"Added to cart", cart_updated:"Updated cart", cart_removed:"Removed from cart",
  buy_now:"Selected Buy now", checkout_started:"Opened delivery form", quote_ready:"Received delivery total",
  pay_clicked:"Clicked Pay", checkout_submitted:"Submitted checkout", payment_handoff:"Redirected to payment",
  transfer_error:"Photo transfer failed", preview_error:"Preview failed", catalog_error:"Catalog unavailable",
  checkout_error:"Checkout failed", quote_error:"Delivery quote failed",
};
const describe = (name:string)=>actions[name] ?? name.replaceAll("_"," ");
function JourneyRow({j,partner}:{j:Journey;partner:string}) {
  const reverse = [...j.events].reverse();
  const selection = reverse.find(e=>e.moulding);
  const last = reverse[0];
  const amount = reverse.find(e=>e.estimate!=null || ["cart_removed","cart_updated","cart_added","buy_now","size_selected","moulding_selected"].includes(e.name));
  const value = amount?.estimate!=null
    ? (amount.name==="checkout_started" ? "Print subtotal " : "Quoted total ")+money(amount.estimate)
    : selection?.catalog!=null && selection.name!=="cart_removed" ? "Item estimate "+money(selection.catalog) : "";
  const steps = [
    ...j.events.map(e=>({at:e.at,title:describe(e.name),detail:[e.moulding,e.size,e.quantity && "Qty "+e.quantity,
      e.estimate!=null && money(e.estimate),e.device,e.photo && "Photo "+e.photo].filter(Boolean).join(" · "),error:e.name.endsWith("_error")})),
    ...j.orders.flatMap(o=>{
      const detail = [o.test?"Sandbox":"",o.code,money(o.amount)].filter(Boolean).join(" · ");
      const created = {at:o.created,title:"Order created",detail,error:false};
      return o.verified ? [created,{...created,at:o.verified,title:"Payment verified"}] : [created];
    }),
  ].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  const latest = steps[steps.length-1];
  return <details className="border-t border-black/10">
    <summary className="cursor-pointer py-5">
      <span className="inline-grid w-[92%] gap-3 align-middle lg:grid-cols-3">
        <span className="break-words">
          <strong>{j.clientName || partner}</strong>
          {j.clientName && <span className="block text-xs">{partner}</span>}
          <span className="block text-xs">{j.account ? "Account "+j.account : "Guest · "+j.session.slice(0,8)}</span>
          <span className={muted}>{time(latest?.at ?? j.latest)} · {j.count} events</span>
        </span>
        <span className="break-words">
          {selection ? [selection.moulding,selection.size,selection.quantity && "× "+selection.quantity].filter(Boolean).join(" · ") : "Frame not recorded"}
          <span className="block text-xs">{j.orders.length ? j.orders.map(o=>o.code+" · "+money(o.amount)).join(", ") : value || "Value unavailable"}</span>
        </span>
        <span>
          <strong className="text-[var(--accent)]">{stages[j.stage]}</strong>
          <span className="block text-xs">{j.stage==="inactive"?"Stopped after":"Last recorded"} · {latest?.title ?? describe(last.name)}</span>
        </span>
      </span>
    </summary>
    <div className="mb-4 space-y-4 bg-[var(--paper)] p-4 text-xs sm:p-6">
      <p className="break-words">Session {j.session} · Started {time(j.started)} · Gallery {j.gallery ?? "—"} · Creator {j.creator ?? "—"}</p>
      {j.orders.map(o=><p key={o.code}>{o.code} · {o.status.replaceAll("_"," ")}{o.test?" · Sandbox":""}</p>)}
      {j.count>100 && <p>Showing the latest 100 signals plus linked orders.</p>}
      <ol className="ml-1 border-l border-black/20">
        {steps.map((step,i)=><li key={i} className="relative grid gap-1 pb-5 pl-5 last:pb-0 sm:grid-cols-[10rem_1fr]">
          <span aria-hidden className={"absolute -left-[5px] top-1 h-[9px] w-[9px] rounded-full "+(step.error?"bg-red-600":i===steps.length-1?"bg-[var(--accent)] ring-4 ring-black/10":"bg-stone-400")}/>
          <time dateTime={step.at} className={muted}>{time(step.at)}</time>
          <div className="break-words"><strong className={step.error?"text-red-800":""}>{step.title}</strong><p className={muted}>{step.detail}</p></div>
        </li>)}
      </ol>
    </div>
  </details>;
}

function StoreSales({revision}:{revision:number}) {
  const [period,setPeriod] = useState("30");
  const [category,setCategory] = useState<"frames"|"finishes"|"sizes">("frames");
  const [result,setResult] = useState<{key:string; sales?:SalesReport}>();
  const key = period+"-"+revision;
  useEffect(()=>{
    const controller = new AbortController();
    fetch("/api/admin/sales?days="+period,{signal:controller.signal,cache:"no-store"})
      .then(async res=>{
        if(!res.ok) throw Error();
        const sales:SalesReport = await res.json();
        if(!controller.signal.aborted) setResult({key,sales});
      }).catch(()=>{if(!controller.signal.aborted) setResult({key})});
    return ()=>controller.abort();
  },[key,period]);
  const sales = result?.key===key ? result.sales : undefined;
  const total = sales?.revenue.reduce((a,b)=>a+b,0) ?? 0;
  const peak = Math.max(1,...sales?.revenue ?? []);
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className={heading}>Store sales</h2>
      <select aria-label="Store sales period" className={control} value={period} onChange={e=>setPeriod(e.target.value)}>
        {[7,30,90].map(n=><option key={n} value={n}>Last {n} days</option>)}
      </select>
    </div>
    {!sales ? <p role="status" className={panel}>{result?.key===key?"Sales unavailable. Try Refresh.":"Loading verified sales…"}</p> :
    <div className="grid xl:grid-cols-5 gap-4">
      <div className={panel+" xl:col-span-3 min-w-0"}>
        <p className={muted}>Gross revenue · All channels · Verified payments only</p>
        <strong className="block mt-2 text-3xl">{money(total)}</strong>
        <p className="mt-2">{sales.count} orders · Average {sales.count ? money(Math.round(total/sales.count)) : "—"}</p>
        <p className={muted+" mt-1"}>Previous {period} days {money(sales.previous)} {sales.previous>0 && " ("+((total/sales.previous-1)*100).toFixed(1)+"%)"}</p>
        <div className="flex items-end h-36 mt-5 gap-px border-b border-black/15">
          {sales.revenue.map((amount,i)=>{
            const label = time(new Date(sales.start+i*86400000).toISOString())+" · "+money(amount);
            return <div key={i} title={label} className="flex-1 bg-[#456854] hover:bg-[#25372f]" style={{height:100*amount/peak+"%"}}><span className="sr-only">{label}</span></div>
          })}
        </div>
        <div className={muted+" flex justify-between mt-2"}><span>{time(new Date(sales.start).toISOString())}</span><span>24-hour intervals</span><span>Now</span></div>
      </div>
      <div className={panel+" xl:col-span-2 min-w-0"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">Best sellers</h3>
          <select aria-label="Rank by" className={control} value={category} onChange={e=>setCategory(e.target.value as typeof category)}>
            <option value="frames">Frames</option><option value="finishes">Finishes</option><option value="sizes">Sizes</option>
          </select>
        </div>
        {!sales[category].length && <p className="mt-4">No verified sales in this period.</p>}
        {sales[category].map(([label,n])=><div key={label} className="mt-4">
          <div className="flex justify-between gap-3"><span className="break-words min-w-0">{label}</span><strong className="shrink-0">{n} sold</strong></div>
          <div className="h-1 mt-1 bg-stone-100"><div className="h-full bg-[#456854]" style={{width:100*n/sales[category][0][1]+"%"}}/></div>
        </div>)}
      </div>
    </div>}
  </section>
}

export default function Analytics() {
  const [mode,setMode] = useState("live");
  const [days,setDays] = useState("30");
  const [partner,setPartner] = useState("");
  const [stage,setStage] = useState("all");
  const [page,setPage] = useState(1);
  const [revision,refresh] = useState(0);
  const [result,setResult] = useState<{key:string;data?:Report}>();
  const params = new URLSearchParams({days,mode,stage,page:String(page),...(partner ? {partner} : {})}).toString();
  const key = params+"#"+revision;
  useEffect(()=>{
    const controller = new AbortController();
    void fetch("/api/admin/analytics?"+params,{signal:controller.signal,cache:"no-store"})
      .then(async response=>{
        if (!response.ok) throw Error();
        const data:Report = await response.json();
        if (!controller.signal.aborted) setResult({key,data});
      }).catch(()=>{if (!controller.signal.aborted) setResult({key})});
    return ()=>controller.abort();
  },[key,params]);
  const report = result?.key===key ? result.data : undefined;
  const partners = report?.partners ?? result?.data?.partners ?? [];
  const stats = partner ? report?.partners.find(row=>row.partner===partner) : report?.summary;
  const selectPartner = (value:string)=>{setPartner(value);setPage(1)};
  return <AdminShell heading="Analytics" description="Store sales and partner journeys · Pakistan time"
    actions={<button className={control} onClick={()=>refresh(n=>n+1)}>Refresh</button>}>
    <div className="space-y-5 font-sans-ui text-sm tabular-nums">
      <StoreSales revision={revision}/>
      <h2 className={heading+" pt-4"}>Partner sessions</h2>
      <div className="flex flex-wrap gap-2">
        <select className={control} aria-label="Activity environment" value={mode} onChange={e=>{setMode(e.target.value);setPartner("");setStage("all");setPage(1)}}>
          {Object.entries({live:"Live",sandbox:"Sandbox",unknown:"Unclassified"}).map(([id,label])=>
            <option key={id} value={id}>{label}{result?.data && " · "+(result.data.counts[id] ?? 0)}</option>)}
        </select>
        <select aria-label="Period" className={control} value={days} onChange={e=>{setDays(e.target.value);setPage(1)}}>
          {[1,7,30,90].map(d=><option value={d} key={d}>{d===1?"Last 24 hours":"Last "+d+" days"}</option>)}
        </select>
        <select aria-label="Partner" className={control} value={partner} onChange={e=>selectPartner(e.target.value)}>
          <option value="">All partners</option>
          {partner && !partners.some(p=>p.partner===partner) && <option>{partner}</option>}
          {partners.map(p=><option key={p.partner} value={p.partner!}>{result?.data?.labels[p.partner!] ?? p.partner}</option>)}
        </select>
      </div>
      {mode==="unknown" && <p>These sessions have no verified environment. They are excluded from live metrics.</p>}
      {mode==="sandbox" && <p>Test activity only. Sandbox orders do not generate revenue.</p>}
      {!report ? <p role="status">{result?.key===key?"Could not load analytics. Try Refresh.":"Loading journeys…"}</p>
        : !stats?.sessions ? <p className={panel}>No tracked activity for this selection. Check the environment filter for sandbox or unclassified sessions.</p> : <>
        <div className="grid grid-cols-2 gap-px border border-black/10 bg-black/10 xl:grid-cols-4">
          {[
            ["Sessions",stats.sessions,"Includes guests"],
            mode==="sandbox" ? ["Test payments",stats.tests,"Verified test orders"] : ["Paid conversion",conversion(stats.paid,stats.sessions),stats.paid+" paid sessions"],
            ["Gross revenue",money(stats.revenue),stats.orders+" verified orders"],
            ["Possibly abandoned",stats.inactive,"30+ minutes inactive"],
          ].map(([label,value,note])=><div key={label} className="bg-white p-4 sm:p-5">
            <p>{label}</p><p className="my-2 break-words text-xl font-semibold md:text-2xl">{value}</p><p className={muted}>{note}</p>
          </div>)}
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <section className={panel}>
            <h2 className={heading}>Conversion funnel</h2>
            <p className={muted}>Each step counts once per session. Buy now can skip the cart.</p>
            {([["Preview ready",stats.previews],["Added to cart",stats.carts],["Checkout started",stats.checkouts],["Payment verified",stats.paid]] as const)
              .map(([name,n])=><div className="mt-4" key={name}>
                <div className="mb-1 flex justify-between gap-2"><span>{name}</span><span>{n} · {conversion(n,stats.sessions)}</span></div>
                <div className="h-2 bg-[var(--stone)]"><div className="h-full bg-[var(--accent)]" style={{width:100*n/stats.sessions+"%"}}/></div>
              </div>)}
            <button className="mt-5 text-left w-full bg-stone-100 p-4" onClick={()=>{
              setStage("inactive");setPage(1);
              document.getElementById("journeys")?.scrollIntoView({block:"start"});
            }}>
              <strong>{stats.inactive} inactive checkouts · {conversion(stats.inactive,stats.checkouts)} of checkout starts →</strong>
              <span className="block text-xs mt-1">No order and no activity for at least 30 minutes. View journeys.</span>
            </button>
            <p className="mt-5 text-xs">Excluded from sales and conversion · {stats.tests} verified sandbox orders</p>
          </section>
          <section className={panel+" min-w-0"}>
            <h2 className={heading}>Partner comparison</h2>
            <p className={muted}>All partners in this period · Select a partner to filter.</p>
            <div className="mt-4 max-h-64 overflow-auto">
              <table className="w-full text-right text-xs">
                <thead><tr>{["Partner","Sessions","Paid %","Revenue"].map(h=><th key={h} className="whitespace-nowrap py-3 pl-3 first:pl-0 first:text-left">{h}</th>)}</tr></thead>
                <tbody>{partners.map(p=><tr key={p.partner} className="border-t border-black/10">
                  <td className="text-left"><button className="min-h-11 underline underline-offset-4" onClick={()=>selectPartner(p.partner!)}>{report.labels[p.partner!]}</button></td>
                  <td>{p.sessions}</td><td>{conversion(p.paid,p.sessions)}</td><td className="whitespace-nowrap pl-3">{money(p.revenue)}</td>
                </tr>)}</tbody>
              </table>
            </div>
          </section>
        </div>
        <section id="journeys" className={panel+" scroll-mt-20"}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={heading}>Customer journeys · {report.matches}</h2>
            <select aria-label="Journey status" className={control} value={stage} onChange={e=>{setStage(e.target.value);setPage(1)}}>
              {Object.entries(stages).filter(([id])=>id==="sandbox" ? mode==="sandbox" : id!=="paid" || mode==="live").map(([v,label])=><option key={v} value={v}>{label}</option>)}
            </select>
          </div>
          <p className={muted+" my-4"}>Possible abandonment means checkout started, no linked order and no activity for 30 minutes. The last recorded step may be incomplete. Item estimates use current catalog prices without delivery.</p>
          {!report.journeys.length && <p>No matching journeys.</p>}
          {report.journeys.map(j=><JourneyRow key={j.partner+j.session} j={j} partner={report.labels[j.partner]}/>)}
          {(page>1 || report.matches>20) && <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button className={control} disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button>
            Page {page}
            <button className={control} disabled={page*20>=report.matches} onClick={()=>setPage(page+1)}>Next</button>
          </div>}
        </section>
      </>}
    </div>
  </AdminShell>;
}
