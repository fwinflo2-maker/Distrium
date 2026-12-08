"use client";
import { useState } from "react";

/** Barres horizontales classées (une série, une teinte). Valeur en encre de texte, infobulle au survol. */
export default function BarList({ rows, color = "#155238" }: {
  rows: { label: string; value: number; display: string; tip?: string }[]; color?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...rows.map((r) => r.value), 1);
  if (!rows.length) return <Empty />;
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={r.label} className="relative grid grid-cols-[minmax(0,9.5rem)_1fr_auto] items-center gap-3 rounded-lg px-1 py-0.5"
          onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
          <span className="truncate text-[0.88rem] text-ink" title={r.label}>{r.label}</span>
          <span className="relative h-2 rounded-full bg-layer-2">
            <span className="absolute inset-y-0 left-0 rounded-full transition-[width,opacity] duration-500"
              style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%`, background: color, opacity: hover === null || hover === i ? 1 : 0.35 }} />
          </span>
          <span className="num text-right text-[0.88rem] font-medium text-ink-2">{r.display}</span>
          {hover === i && r.tip && (
            <span className="pointer-events-none absolute -top-9 left-40 z-10 whitespace-nowrap rounded-[var(--radius-ui)] bg-layer px-2.5 py-1.5 text-xs shadow-[var(--shadow-lift)]">{r.tip}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Empty({ text = "Aucune donnée sur la période." }: { text?: string }) {
  return <div className="grid h-32 place-items-center rounded-[var(--radius-ui)] bg-layer-2 text-sm text-ink-3">{text}</div>;
}
