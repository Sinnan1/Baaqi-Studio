"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

function sanitizeNext(value: string | null): string {
  if (!value) return "/admin";
  if (!value.startsWith("/admin") || value.startsWith("//")) return "/admin";
  return value;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = sanitizeNext(searchParams.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not sign in. Please try again.");
        setSubmitting(false);
        return;
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError("Network error. Please check your connection and try again.");
      setSubmitting(false);
    }
  };

  return (
    <main
      id="main-content"
      className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col"
    >
      <header className="px-6 md:px-10 py-4 border-b border-[var(--ink)]/10 bg-white">
        <Link href="/" className="font-bold tracking-[0.2em] uppercase text-sm">
          BAAQI
        </Link>
      </header>

      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-sm bg-white border border-[var(--ink)]/10 p-8 space-y-5"
        >
          <div className="space-y-1">
            <p className="font-sans-ui text-[11px] uppercase tracking-[0.18em] text-[var(--ink-soft)]">
              BAAQI Studio · Admin
            </p>
            <h1 className="text-3xl font-bold leading-tight">Sign in</h1>
            <p className="font-sans-ui text-xs text-[var(--ink-soft)]">
              Manage the moulding library, stock, orders and payments.
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="font-sans-ui text-xs font-medium text-[var(--accent)] bg-[var(--accent)]/5 border border-[var(--accent)]/20 px-3 py-2"
            >
              {error}
            </p>
          )}

          <label className="block font-sans-ui text-xs space-y-1.5">
            <span className="font-medium">Email</span>
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="studio@baaqi.pk"
              className="w-full min-h-11 border border-[var(--ink)]/20 px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-[var(--ink)]"
            />
          </label>

          <label className="block font-sans-ui text-xs space-y-1.5">
            <span className="font-medium">Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full min-h-11 border border-[var(--ink)]/20 px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-[var(--ink)]"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-11 py-3 bg-[var(--accent)] text-[var(--paper)] font-sans-ui text-sm font-medium tracking-wide hover:bg-[var(--accent-soft)] disabled:opacity-50 transition-colors"
          >
            {submitting ? "Signing in…" : "Sign in"}
          </button>

          <p className="font-sans-ui text-[11px] text-[var(--ink-soft)] text-center">
            <Link href="/" className="underline hover:text-[var(--ink)]">
              Back to storefront
            </Link>
          </p>
        </form>
      </div>
    </main>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--paper)] flex items-center justify-center font-sans-ui text-sm text-[var(--ink-soft)]">
          Loading sign in…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
