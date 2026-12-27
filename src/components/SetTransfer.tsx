"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { restore, resume } from "@/lib/set-queue";
import { getBag, subscribeBag } from "@/lib/store";

export default function SetTransfer() {
  return <Suspense fallback={null}><TransferNotice /></Suspense>;
}

function TransferNotice() {
  const path = usePathname();
  const [failed, setFailed] = useState<string>();
  useEffect(() => {
    void restore();
    const sync = () => setFailed(getBag().find(l => l.transferStatus === "error")?.transferJobId);
    sync();
    return subscribeBag(sync);
  }, []);
  if (!failed || path === "/sets" || path === "/checkout") return null;
  return <aside className="fixed top-24 right-3 z-40 bg-[var(--paper)] p-3 shadow text-sm [body[data-bag-open]_&]:hidden">
    Wall Set upload paused. <button className="underline" onClick={() => void resume(failed)}>Retry</button>
  </aside>;
}
