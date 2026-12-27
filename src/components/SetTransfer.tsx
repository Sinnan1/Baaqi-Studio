
"use client";
import Link from "next/link";
import { useEffect } from "react";
import { cancel, dismiss, restore, resume, useQueue } from "@/lib/set-queue";

export default function SetTransfer() {
  const { phase, text, percent } = useQueue();
  useEffect(() => { void restore(); }, []);
  useEffect(() => {
    if (phase !== "done") return;
    const timer = setTimeout(dismiss, 6000);
    return () => clearTimeout(timer);
  }, [phase]);
  if (!text) return null;
  return <aside aria-label="Wall set transfer" className="fixed top-20 right-3 z-[100] max-w-[92vw] bg-white px-4 py-3 shadow-lg text-sm text-black">
    <span role="status">{text}</span>
    {phase === "paused" && <button className="ml-3 underline" onClick={resume}>Resume</button>}
    {phase === "done" && <Link className="ml-3 underline" href="/checkout">Checkout</Link>}
    <button className="ml-3 underline" onClick={() => void cancel()}>{phase === "done" ? "Dismiss" : "Cancel"}</button>
    {percent != null && <progress className="block mt-2 w-full h-1" value={percent} max={100} />}
  </aside>;
}
