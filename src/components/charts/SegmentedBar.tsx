"use client";
import { useState } from "react";

// Palette catégorielle validée (validate_palette.js, surface #fffdf9 : toutes vérifications OK)
export const PAYMENT_COLORS: Record<string, string> = {
  cash: "#155238", mobile_money: "#4f7fb0", cheque: "#b08a4a", transfer: "#8a8fa8",
};
export const PAYMENT_LABELS: Record<string, string> = {
  cash: "Espèces", mobile_money: "Mobile Money", cheque: "Chèque", transfer: "Virement", rebate: "Avoir", deposit: "Caution",
};

/** Barre segmentée haute (28 px) + légende avec montants : un tout réparti en parts. */
export default function SegmentedBar({ parts }: { parts: { key: string; value: number; display: string }[] }) {
  const [hover, setHover] = useState<string | null>(null);
  const total = parts.reduce((s, p) => s + p.value, 0);
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div>
      <div className="flex h-3 gap-[3px]" role="img" aria-label="Répartition des encaissements par mode">
        {total === 0 && <div className="h-full w-full rounded-full bg-layer-2" />}
        {shown.map((p) => (
          <div key={p.key} onPointerEnter={() => setHover(p.key)} onPointerLeave={() => setHover(null)}
            className="relative h-full rounded-full transition-opacity first:rounded-l-full"
            style={{ width: `${(p.value / total) * 100}%`, background: PAYMENT_COLORS[p.key] ?? "#7d7262", opacity: hover && hover !== p.key ? 0.35 : 1 }}>
          </div>
        ))}
      </div>
      <ul className="mt-5 grid grid-cols-1 divide-y divide-line">
        {parts.map((p) => (
          <li key={p.key} className={`flex items-center gap-2.5 py-2.5 text-[0.9rem] transition-opacity ${hover && hover !== p.key ? "opacity-40" : ""}`}
            onPointerEnter={() => setHover(p.key)} onPointerLeave={() => setHover(null)}>
            <span className="h-2 w-2 rounded-full" style={{ background: PAYMENT_COLORS[p.key] ?? "#7d7262" }} />
            <span className="text-ink">{PAYMENT_LABELS[p.key] ?? p.key}</span>
            <span className="num ml-auto text-ink-3">{total ? `${Math.round((p.value / total) * 100)} %` : "—"}</span>
            <span className="num w-32 text-right font-medium">{p.display}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
