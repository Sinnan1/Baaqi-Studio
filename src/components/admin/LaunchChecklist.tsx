"use client";

import { useEffect, useState } from "react";
import { launchTasks } from "@/lib/launch-tasks";

export default function LaunchChecklist() {
  const [done, setDone] = useState<string[] | null>(null);
  const [pending, setPending] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState<boolean>();

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/launch", { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Array.isArray(data.done)) throw new Error();
        if (!controller.signal.aborted) setDone(data.done);
      })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [attempt]);

  async function save(task: string, checked: boolean) {
    setPending(list => [...list, task]);
    setFailed(list => list.filter(id => id !== task));
    try {
      const response = await fetch("/api/admin/launch", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, done: checked }),
      });
      if (!response.ok || !(await response.json()).ok) throw new Error();
      setDone(list => checked ? [...(list ?? []), task] : (list ?? []).filter(id => id !== task));
    } catch {
      setFailed(list => [...list, task]);
    } finally {
      setPending(list => list.filter(id => id !== task));
    }
  }

  const total = launchTasks.length;
  const open = expanded ?? (done?.length !== total);
  return (
    <section className="rounded-xl border border-black/10 bg-white px-5" aria-label="My launch checklist">
      <button type="button" aria-expanded={open} aria-controls="launch-tasks"
        onClick={() => setExpanded(!open)}
        className="flex w-full flex-wrap items-center gap-3 py-4 text-left">
        <span className="mr-auto text-lg font-bold">My launch checklist</span>
        {done && <span className="text-sm tabular-nums" aria-live="polite">
          {done.length} of {total} complete{pending.length > 0 && " · Saving…"}
        </span>}
        <span aria-hidden>{open ? "−" : "+"}</span>
      </button>
      <div id="launch-tasks" hidden={!open} className="border-t border-black/10 py-3">
        {loadError ? <p role="alert">Couldn’t load your saved progress.{" "}
          <button className="underline" onClick={() => { setLoadError(false); setAttempt(n => n + 1); }}>Retry</button>
        </p> : !done && <p role="status">Loading saved progress…</p>}
        <ul className="grid gap-x-6 lg:grid-cols-2">
          {launchTasks.map(([task, label]) => {
            const checked = done?.includes(task) ?? false;
            const busy = pending.includes(task);
            return <li key={task} className={task === "supplier" ? "lg:col-span-2" : ""}>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[#25372f]"
                  checked={busy ? !checked : checked} disabled={!done || busy}
                  onChange={event => void save(task, event.target.checked)} />
                <span className={checked ? "text-black/60 line-through" : ""}>{label}</span>
              </label>
              {task === "supplier" && !checked && <p className="ml-7 mb-2 text-sm text-black/65">
                PKR 800–1,000 per A3 is an estimate. Ask for slim and wide rates and whether cutting, joining, glass, backing and hanging hardware are included.
              </p>}
              {failed.includes(task) && <p role="alert" className="ml-7 text-sm text-red-800">
                Couldn’t confirm this change. <button className="underline" onClick={() => void save(task, !checked)}>Retry save</button>
              </p>}
            </li>;
          })}
        </ul>
      </div>
    </section>
  );
}
