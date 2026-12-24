"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const NAV = [
  { href: "/admin", label: "Home" },
  { href: "/admin/analytics", label: "Analytics" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/frames", label: "Products" },
  { href: "/admin/inventory", label: "Inventory" },
  { href: "/admin/media", label: "Media" },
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

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-[var(--ink)] focus:text-[var(--paper)] focus:px-4 focus:py-2 focus:text-sm"
      >
        Skip to content
      </a>

      <aside className="hidden md:flex md:fixed md:inset-y-0 md:left-0 md:z-40 md:w-64 md:flex-col md:border-r md:border-[var(--ink)]/10 md:bg-white">
        <div className="h-16 flex items-center px-6 border-b border-[var(--ink)]/10">
          <Link
            href="/admin"
            className="font-bold tracking-[0.2em] uppercase text-sm"
          >
            BAAQI
          </Link>
          <span className="font-sans-ui text-[10px] uppercase tracking-[0.12em] text-[var(--ink-soft)] ml-3">
            Admin
          </span>
        </div>
        <nav aria-label="Admin sections" className="flex-1 p-3 space-y-1">
          {NAV.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center px-3 font-sans-ui text-sm transition-colors ${
                  active
                    ? "bg-[var(--ink)] text-[var(--paper)]"
                    : "text-[var(--ink-soft)] hover:bg-[var(--stone)] hover:text-[var(--ink)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="md:ml-64">
        <header className="sticky top-0 z-30 border-b border-[var(--ink)]/10 bg-white/95 backdrop-blur">
          <div className="flex min-h-16 items-center justify-between gap-3 px-4 md:px-8">
            <Link
              href="/admin"
              className="shrink-0 font-bold tracking-[0.2em] uppercase text-sm md:hidden"
            >
              BAAQI
            </Link>
            <div className="ml-auto flex items-center gap-2 font-sans-ui text-xs">
              <a
                href="/studio"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center px-3 text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                Storefront ↗
              </a>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="inline-flex min-h-11 items-center border border-[var(--ink)]/15 px-3 hover:bg-[var(--stone)] disabled:opacity-50"
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </div>
          <nav
            aria-label="Admin sections"
            className="flex items-center gap-1 overflow-x-auto px-2 pb-1 font-sans-ui text-xs md:hidden"
          >
            {NAV.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 shrink-0 items-center px-3 whitespace-nowrap border-b-2 transition-colors ${
                    active
                      ? "border-[var(--accent)] text-[var(--ink)] font-medium"
                      : "border-transparent text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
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
