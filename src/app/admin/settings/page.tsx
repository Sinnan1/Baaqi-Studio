"use client";

import { useEffect, useState } from "react";
import AdminShell from "@/components/admin/AdminShell";
import type { Settings, SettingsResponse } from "@/lib/studio-settings";

const panel = "space-y-4 rounded-xl border border-black/10 bg-white p-5 sm:p-6";
const input = "block min-h-11 w-full border border-black/20 bg-white px-3 py-2 mt-1.5 font-normal";
const heading = "text-xl font-semibold";

async function logoData(file:File) {
  if (!["image/png","image/jpeg","image/webp"].includes(file.type) || file.size>5000000)
    throw Error("Choose a PNG, JPG or WebP up to 5 MB.");
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1,480/image.width,180/image.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1,Math.round(image.width*scale));
    canvas.height = Math.max(1,Math.round(image.height*scale));
    canvas.getContext("2d")!.drawImage(image,0,0,canvas.width,canvas.height);
    const url = canvas.toDataURL("image/png");
    if (url.length>280000) throw Error("Please choose a smaller logo.");
    return url;
  } finally { image.close(); }
}

export default function SettingsPage() {
  const [saved,setSaved] = useState<SettingsResponse>();
  const [draft,setDraft] = useState<Settings>();
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const [retry,setRetry] = useState(0);
  const dirty = JSON.stringify(saved?.values)!==JSON.stringify(draft);

  useEffect(()=>{
    const controller = new AbortController();
    fetch("/api/admin/settings",{cache:"no-store",signal:controller.signal})
      .then(async response=>{
        if(!response.ok) throw Error();
        const data:SettingsResponse = await response.json();
        if(controller.signal.aborted) return;
        setSaved(data);
        setDraft(data.values);
        setError("");
      }).catch(()=>{if(!controller.signal.aborted) setError("Could not load settings.")});
    return ()=>controller.abort();
  },[retry]);

  useEffect(()=>{
    if (!dirty) return;
    const warn = (e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);

  function change<K extends keyof Settings>(group:K,patch:Partial<Settings[K]>) {
    setDraft(old=>old && {...old,[group]:{...old[group],...patch}});
    setError("");
    setNotice("");
  }

  async function submit(e:React.FormEvent) {
    e.preventDefault();
    if(!draft || !saved || !dirty || busy) return;
    if(JSON.stringify(draft.payment)!==JSON.stringify(saved.values.payment) &&
      !window.confirm("Change manual payment instructions for new orders? Verify the recipient and account details before saving.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/settings",{method:"PUT",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({revision:saved.revision,values:draft})});
      const data = await response.json();
      if(!response.ok) {setError(data.error || "Settings were not saved.");return;}
      setSaved(data);
      setDraft(data.values);
      setNotice("Settings saved.");
    } catch { setError("Save not confirmed. Reload to check the latest settings."); }
    finally {setBusy(false)}
  }

  return <AdminShell heading="Settings" description="Manage delivery, manual payments and the details your customers see.">
    {!draft || !saved ? <div className={panel}>{error ? <p role="alert">{error} <button className="underline" onClick={()=>setRetry(n=>n+1)}>Retry</button></p> : "Loading settings…"}</div> :
    <form onSubmit={submit} className="space-y-5">
      <fieldset disabled={busy} className="grid xl:grid-cols-5 gap-5 min-w-0 items-start">
        <div className="xl:col-span-3 space-y-5 min-w-0">
          <section className={panel}>
            <h2 className={heading}>Shipping rates</h2>
            <p className="text-stone-600">Flat rate per new order, including partner checkouts. Enter 0 for free delivery.</p>
            <div className="grid sm:grid-cols-2 gap-4">
              {(["LAHORE","NATIONWIDE"] as const).map(tier=><label key={tier}>
                {tier==="LAHORE"?"Lahore rider":"Nationwide courier"} (PKR)
                <input className={input} type="number" required min="0" max="1000000" step="1"
                  value={Number.isNaN(draft.shipping[tier])?"":draft.shipping[tier]}
                  onChange={e=>change("shipping",{[tier]:e.target.valueAsNumber})}/>
              </label>)}
            </div>
          </section>
          <section className={panel}>
            <h2 className={heading}>Raast &amp; bank transfer</h2>
            <p className="text-stone-600">Shown to manual payment customers. Orders with saved payment details keep their original instructions.</p>
            <div className="grid sm:grid-cols-2 gap-4">
              {([["recipientName","Account title"],["bankName","Bank name"],["raastId","Raast ID"],["iban","IBAN"]] as const).map(([key,label])=>
                <label key={key}>{label}<input className={input} required={key==="recipientName"} maxLength={key==="iban"?50:100} value={draft.payment[key]}
                  onChange={e=>change("payment",{[key]:e.target.value})}/></label>)}
            </div>
            {!draft.payment.raastId && !draft.payment.iban && <p className="text-amber-800">No Raast ID or IBAN configured. Check the transfer instructions before accepting payments.</p>}
            <label className="block">Payment instructions<textarea rows={5} required maxLength={1200} className={input} value={draft.payment.note} onChange={e=>change("payment",{note:e.target.value})}/></label>
          </section>
          <section className={panel}>
            <h2 className={heading}>Business information</h2>
            <p className="text-stone-600">Public contact details for your storefront and customer documents.</p>
            <div className="grid sm:grid-cols-2 gap-4">
              {([["name","Business name"],["address","Public address"],["email","Support email"],["whatsapp","WhatsApp with country code"],["hours","Opening hours"]] as const).map(([key,label])=>
                <label key={key} className={key==="hours"?"sm:col-span-2":""}>{label}
                  <input className={input} required={key!=="whatsapp"} type={key==="email"?"email":"text"} value={draft.business[key]}
                    onChange={e=>change("business",{[key]:e.target.value})}/>
                </label>)}
            </div>
          </section>
          <section className={panel}>
            <h2 className={heading}>Invoice branding</h2>
            <div className="flex gap-4">
              <label className="flex-1">Wordmark<input className={input} required maxLength={40} value={draft.invoice.wordmark} onChange={e=>change("invoice",{wordmark:e.target.value})}/></label>
              <label>Accent<input type="color" className="block mt-1.5 h-11 w-16" value={draft.invoice.accent} onChange={e=>change("invoice",{accent:e.target.value})}/></label>
            </div>
            <label className="block">Logo · PNG, JPG or WebP up to 5 MB
              <input className={input} type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{
                const file=e.target.files?.[0];
                e.target.value="";
                if(!file) return;
                setBusy(true);
                try {change("invoice",{logo:await logoData(file)})}
                catch(err){setError(err instanceof Error ? err.message : "Could not load logo.")}
                finally {setBusy(false)}
              }}/>
            </label>
            {draft.invoice.logo && <button type="button" className="underline" onClick={()=>change("invoice",{logo:""})}>Remove logo</button>}
            <label className="block">Invoice footer<textarea className={input} rows={3} maxLength={360} value={draft.invoice.footer} onChange={e=>change("invoice",{footer:e.target.value})}/></label>
          </section>
        </div>
        <aside className="xl:col-span-2 xl:sticky xl:top-20 space-y-4 min-w-0">
          <div className={panel+" break-words"}>
            <h2 className={heading}>Invoice preview</h2>
            <div className="border border-black/10 p-4 text-xs space-y-4">
              {draft.invoice.logo && <img src={draft.invoice.logo} className="max-w-full max-h-14" alt="Invoice logo"/>}
              <div className="border-b-2 pb-3 flex flex-wrap gap-2 justify-between" style={{color:draft.invoice.accent}}>
                <strong className="tracking-widest">{draft.invoice.wordmark}</strong><strong>INVOICE · SAMPLE</strong>
              </div>
              <p>{[draft.business.name,draft.business.address,draft.business.email,draft.business.whatsapp].filter(Boolean).join(" · ")}</p>
              <div className="border-y border-black/10 py-3 space-y-2">
                <p>Sample frame <span className="float-right">PKR 2,000</span></p>
                <p>Lahore shipping <span className="float-right">PKR {draft.shipping.LAHORE || 0}</span></p>
              </div>
              <p className="font-bold" style={{color:draft.invoice.accent}}>Total <span className="float-right">PKR {(2000+(draft.shipping.LAHORE || 0)).toLocaleString("en-PK")}</span></p>
              <p className="whitespace-pre-line">{draft.invoice.footer}</p>
            </div>
            <p className="text-xs text-stone-600">Reprints use current branding. Refresh open order tabs after saving.</p>
          </div>
        </aside>
      </fieldset>
      <div className="sticky bottom-0 z-10 bg-white border border-black/15 rounded-xl p-4 flex flex-wrap gap-3 items-center">
        <div className="flex-1 min-w-40 break-words">
          {error ? <p role="alert" className="text-red-800">{error}</p> :
          <p role="status">{dirty?"Unsaved changes":notice || (saved.updatedAt?"Last saved by "+saved.updatedBy+" · "+new Date(saved.updatedAt).toLocaleString():"Using studio defaults")}</p>}
        </div>
        <button type="button" className="min-h-11 px-3 disabled:opacity-40" disabled={!dirty || busy} onClick={()=>{setDraft(saved.values);setError("");setNotice("")}}>Discard</button>
        <button className="min-h-11 px-4 bg-[#25372f] text-white disabled:opacity-50" disabled={!dirty || busy} type="submit">{busy?"Working…":"Save settings"}</button>
      </div>
    </form>}
  </AdminShell>;
}
