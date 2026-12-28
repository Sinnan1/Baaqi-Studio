"use client";

import React, { useRef, useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";


import "./admin.css";

const NAV = [
  ["/admin", "Dashboard", "Overview", "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z"],
  ["/admin/orders", "Orders", "Operations", "M4 7h16l1 14H3L4 7z M8 9V6a4 4 0 018 0v3"],
  ["/admin/inventory", "Inventory", "", "M3 6l9-4 9 4v12l-9 4-9-4z M3 6l9 5 9-5 M12 11v11 M8 4l9 4"],
  ["/admin/frames", "Products", "Catalogue", "M3 3h18v18H3z M7 7h10v10H7z"],
  ["/admin/media", "Media library", "", "M3 3h18v18H3z M3 17l6-6 5 5 3-3 4 4 M15 7h1v1h-1z"],
  ["/admin/analytics", "Analytics", "Insights", "M4 3v17h17 M9 16v-5 M14 16V5 M19 16V8"],
  ["/admin/settings", "Settings", "Studio", "M3 6h5m4 0h9M3 12h11m4 0h3M3 18h5m4 0h9 M8 4h4v4H8z M14 10h4v4h-4z M8 16h4v4H8z"],
];

export default function AdminShell({
  children,
  heading,
  description,
  actions,
}: {
  children: React.ReactNode;
  heading: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      // ignore network failures — still return to login
    }
    router.replace("/admin/login");
    router.refresh();
  };

  const isActive = (href: string) =>
    href === "/admin"
      ? pathname === "/admin"
      : pathname === href || pathname.startsWith(`${href}/`);


  const menu = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const current = NAV.find(([href]) => isActive(href));
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
        event.preventDefault();
        search.current?.showModal();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  const navigation = (
    <nav aria-label="Admin sections" className="flex flex-col h-full p-4 overflow-y-auto">
      <div className="flex items-center justify-between px-3 py-2">
        <Link href="/admin" className="font-bold tracking-[.22em]">BAAQI</Link>
        <span className="text-xs text-[var(--ink-soft)]">Admin</span>
        <button className="md:hidden p-2" aria-label="Close navigation" onClick={() => menu.current?.close()}>✕</button>
      </div>
      {NAV.map(([href,label,group,path]) => (
        <React.Fragment key={href}>
          {group && <p className="mt-7 mb-2 px-3 uppercase text-[11px] tracking-[.14em] text-[var(--ink-soft)]">{group}</p>}
          <Link href={href} onClick={() => menu.current?.close()} aria-current={isActive(href) ? "page" : undefined}
            className="flex gap-3 items-center px-3 min-h-11 rounded-lg hover:bg-stone-100 aria-[current=page]:bg-[#25372f] aria-[current=page]:text-white">
            <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round"><path d={path}/></svg>
            {label}
          </Link>
        </React.Fragment>
      ))}
      <div className="mt-auto pt-8">
        <a className="block border-t border-black/10 p-3" href="/studio" target="_blank" rel="noreferrer">View Studio ↗</a>
        <button className="p-3" onClick={handleSignOut} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"}</button>
      </div>
    </nav>
  );

  return (
    <div className="admin-ui font-sans-ui text-sm min-h-screen bg-[#f7f7f5] text-[var(--ink)]">
      <a href="#admin-main" className="sr-only focus:not-sr-only">Skip to content</a>
      <aside className="hidden md:block fixed inset-y-0 left-0 w-64 bg-white border-r border-black/10">{navigation}</aside>
      <dialog className="m-0 w-72 h-dvh max-h-none" ref={menu}>{navigation}</dialog>
      <dialog ref={search} aria-label="Quick search" className="mx-auto mt-[12vh] w-[min(92vw,480px)] rounded-xl p-5">
        <div className="flex justify-between items-center mb-3"><strong>Quick search</strong><button className="p-2" onClick={() => search.current?.close()}>Close</button></div>
        <input autoFocus type="search" aria-label="Find a page or order" placeholder="Find a page or order code" className="border border-black/20 p-3 w-full mb-2" value={query} onChange={e=>setQuery(e.target.value)}/>
        {[...NAV, ["/admin/frames/new","Add product"]].filter(([,label])=>label.toLowerCase().includes(query.trim().toLowerCase())).map(([href,label]) =>
          <Link className="block p-3 hover:bg-stone-100" key={href} onClick={()=>search.current?.close()} href={href}>{label} →</Link>)}
        {query.trim() && <Link className="block p-3 bg-stone-100 break-words" onClick={()=>search.current?.close()} href={"/admin/orders?q="+encodeURIComponent(query.trim())}>Search orders for “{query.trim()}” →</Link>}
      </dialog>
      <div className="md:ml-64">
        <header className="sticky top-0 z-30 border-b border-black/10 bg-white flex min-h-16 items-center gap-3 px-4 md:px-8">
          <button className="md:hidden text-xl min-h-11 w-11" aria-label="Open navigation" onClick={()=>menu.current?.showModal()}>☰</button>
          <Link href="/admin" className="hidden sm:block text-stone-500">Admin</Link>
          <span className="hidden sm:block">/　{current?.[1]}</span>
          <button className="ml-auto border border-black/15 px-3 min-h-10" onClick={()=>search.current?.showModal()}>Search <kbd className="hidden lg:inline ml-5 text-xs text-stone-500">Ctrl K</kbd></button>
          <Link className="bg-[#25372f] text-white rounded-lg px-3 py-3" href="/admin/frames/new">+ Product</Link>
        </header>
        <main
          id="admin-main"
          className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8 md:py-10 space-y-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-3xl md:text-4xl font-bold leading-tight tracking-[-0.02em]">
                {heading}
              </h1>
              {description && (
                <p className="mt-1.5 max-w-2xl font-sans-ui text-sm text-[var(--ink-soft)]">
                  {description}
                </p>
              )}
            </div>
            {actions && (
              <div className="flex max-w-full flex-wrap items-center gap-2">
                {actions}
              </div>
            )}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
