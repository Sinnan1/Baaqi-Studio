"use client";

import { useEffect, useState } from "react";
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

export default function Analytics() {
  const [days,setDays] = useState("30");
  const [partner,setPartner] = useState("");
  const [stage,setStage] = useState("all");
  const [page,setPage] = useState(1);
  const [revision,refresh] = useState(0);
  const [result,setResult] = useState<{key:string;data?:Report}>();
  const params = new URLSearchParams({days,stage,page:String(page),...(partner ? {partner} : {})}).toString();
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
  return <AdminShell heading="Partner analytics" description="Framing sessions active in the selected period · Pakistan time"
    actions={<button className={control} onClick={()=>refresh(n=>n+1)}>Refresh</button>}>
    <div className="space-y-5 font-sans-ui text-sm tabular-nums">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Period" className={control} value={days} onChange={e=>{setDays(e.target.value);setPage(1)}}>
          {[1,7,30,90].map(d=><option value={d} key={d}>{d===1?"Last 24 hours":"Last "+d+" days"}</option>)}
        </select>
        <select aria-label="Partner" className={control} value={partner} onChange={e=>selectPartner(e.target.value)}>
          <option value="">All partners</option>
          {partner && !partners.some(p=>p.partner===partner) && <option>{partner}</option>}
          {partners.map(p=><option key={p.partner}>{p.partner}</option>)}
        </select>
      </div>
      {!report ? <p role="status">{result?.key===key?"Could not load analytics. Try Refresh.":"Loading journeys…"}</p>
        : !stats?.sessions ? <p className={panel}>No tracked activity for this selection.</p> : <>
        <div className="grid grid-cols-2 gap-px border border-black/10 bg-black/10 xl:grid-cols-4">
          {[
            ["Sessions",stats.sessions,"Includes guests"],
            ["Paid conversion",conversion(stats.paid,stats.sessions),stats.paid+" paid sessions"],
            ["Gross revenue",money(stats.revenue),stats.orders+" verified orders"],
            ["Possibly abandoned",stats.inactive,"30+ minutes inactive"],
          ].map(([label,value,note])=><div key={label} className="bg-white p-4 sm:p-5">
            <p>{label}</p><p className="my-2 break-words text-xl font-semibold md:text-2xl">{value}</p><p className={muted}>{note}</p>
          </div>)}
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <section className={panel}>
            <h2 className={heading}>Session activity</h2>
            <p className={muted}>Each step counts once per session. Buy now can skip the cart.</p>
            {([["Preview ready",stats.previews],["Added to cart",stats.carts],["Checkout started",stats.checkouts],["Payment verified",stats.paid]] as const)
              .map(([name,n])=><div className="mt-4" key={name}>
                <div className="mb-1 flex justify-between gap-2"><span>{name}</span><span>{n} · {conversion(n,stats.sessions)}</span></div>
                <div className="h-2 bg-[var(--stone)]"><div className="h-full bg-[var(--accent)]" style={{width:100*n/stats.sessions+"%"}}/></div>
              </div>)}
            <p className="mt-5 text-xs">Excluded from sales and conversion · {stats.tests} verified sandbox orders</p>
          </section>
          <section className={panel+" min-w-0"}>
            <h2 className={heading}>Partner comparison</h2>
            <p className={muted}>All partners in this period · Select a partner to filter.</p>
            <div className="mt-4 max-h-64 overflow-auto">
              <table className="w-full text-right text-xs">
                <thead><tr>{["Partner","Sessions","Paid %","Revenue"].map(h=><th key={h} className="whitespace-nowrap py-3 pl-3 first:pl-0 first:text-left">{h}</th>)}</tr></thead>
                <tbody>{partners.map(p=><tr key={p.partner} className="border-t border-black/10">
                  <td className="text-left"><button className="min-h-11 underline underline-offset-4" onClick={()=>selectPartner(p.partner!)}>{p.partner}</button></td>
                  <td>{p.sessions}</td><td>{conversion(p.paid,p.sessions)}</td><td className="whitespace-nowrap pl-3">{money(p.revenue)}</td>
                </tr>)}</tbody>
              </table>
            </div>
          </section>
        </div>
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={heading}>Customer journeys · {report.matches}</h2>
            <select aria-label="Journey status" className={control} value={stage} onChange={e=>{setStage(e.target.value);setPage(1)}}>
              {Object.entries(stages).map(([v,label])=><option key={v} value={v}>{label}</option>)}
            </select>
          </div>
          <p className={muted+" my-4"}>Possible abandonment means checkout started, no linked order and no activity for 30 minutes. Some events may be missing.</p>
          {!report.journeys.length && <p>No matching journeys.</p>}
          {report.journeys.map(j=><details key={j.partner+j.session} className="border-t border-black/10">
            <summary className="cursor-pointer py-4">
              <span className="inline-flex w-[92%] flex-wrap items-center justify-between gap-2 align-middle">
                <span className="break-all">{j.partner} · {j.account ? "Account "+j.account : "Guest"}</span>
                <span className={muted}>{time(j.latest)} · {j.count} events</span>
                <strong className="text-[var(--accent)]">{stages[j.stage]}</strong>
              </span>
            </summary>
            <div className="mb-4 space-y-3 bg-[var(--paper)] p-4 text-xs">
              <p className="break-words">Session {j.session} · Started {time(j.started)} · Gallery {j.gallery ?? "—"} · Creator {j.creator ?? "—"}</p>
              {j.orders.map(o=><p key={o.code} className="font-semibold">{o.test?"Sandbox · ":""}{o.code} · {money(o.amount)} · {o.status.replaceAll("_"," ")} · Created {time(o.created)}{o.verified && " · Verified "+time(o.verified)}</p>)}
              {j.count>100 && <p>Showing the latest 100 events.</p>}
              <ol>{j.events.map((e,i)=><li key={i} className="flex flex-wrap gap-x-4 gap-y-1 border-t border-black/10 py-2">
                <span>{time(e.at)}</span><strong className="capitalize">{e.name.replaceAll("_"," ")}</strong>
                <span className="break-all">{[e.device,e.photo && "Photo "+e.photo,e.size,e.moulding].filter(Boolean).join(" · ")}</span>
              </li>)}</ol>
            </div>
          </details>)}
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
