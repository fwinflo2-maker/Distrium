"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { Alert } from "@/lib/services/alerts";

export default function AlertsBell({ alerts }: { alerts: Alert[] }) {
  const box = useRef<HTMLDetailsElement>(null);
  const path = usePathname();
  // La liste se referme après navigation, au clic à côté et avec Échap.
  useEffect(() => { box.current?.removeAttribute("open"); }, [path]);
  useEffect(() => {
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) box.current?.removeAttribute("open");
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, []);
  const label = alerts.length ? `Alertes : ${alerts.length}` : "Alertes : aucune";
  return (
    <details ref={box} className="relative">
      <summary className="relative grid h-10 w-10 cursor-pointer list-none place-items-center rounded-[var(--radius-ui)] text-ink-2 transition-colors hover:bg-layer-2 hover:text-ink [&::-webkit-details-marker]:hidden" aria-label={label} title={label}>
        <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" /></svg>
        {alerts.length > 0 && <span className="num absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[0.65rem] font-semibold text-white ring-2 ring-layer">{alerts.length}</span>}
      </summary>
      <div className="panel absolute right-0 top-12 z-30 max-h-[70dvh] w-[min(22rem,85vw)] overflow-y-auto p-1.5 shadow-[var(--shadow-raised)]">
        {alerts.length === 0 ? <p className="p-3 text-[0.9rem] text-ink-3">Rien à signaler.</p> : (
          <ul>{alerts.map((a) => (
            <li key={a.key}><Link href={a.href} className="flex items-start gap-2.5 rounded-[var(--radius-ui)] px-3 py-2.5 text-[0.9rem] hover:bg-layer-2">
              <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.tone === "danger" ? "bg-danger" : "bg-warning"}`} />
              <span>{!a.key.startsWith("objective") && a.key !== "subscription" && <b className="num">{a.count} </b>}{a.label}</span>
            </Link></li>))}</ul>
        )}
      </div>
    </details>
  );
}
