"use client";
import { useState } from "react";
import TrendChart, { type TrendPoint } from "@/components/charts/TrendChart";

/** Deux mesures d'échelles différentes : deux vues à onglets, jamais un double axe. */
export default function TrendPanel({ ca, cases, currency }: { ca: TrendPoint[]; cases: TrendPoint[]; currency: string }) {
  const [tab, setTab] = useState<"ca" | "cases">("ca");
  const sym = currency === "XAF" ? "F" : currency;
  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[1rem] font-semibold">{tab === "ca" ? "Chiffre d'affaires TTC" : "Casiers vendus"}</h2>
          <p className="mt-0.5 text-[0.86rem] text-ink-3">30 derniers jours, ventes validées</p>
        </div>
        <div className="flex rounded-[var(--radius-ui)] bg-layer-2 p-1 text-[0.86rem]" role="tablist">
          {(["ca", "cases"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`min-h-8 rounded-md px-3 font-medium transition-[background-color,color,box-shadow] ${tab === t ? "bg-layer text-ink shadow-[var(--shadow-raised)]" : "text-ink-3 hover:text-ink"}`}>
              {t === "ca" ? "Montant" : "Casiers"}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6">
        {tab === "ca"
          ? <TrendChart points={ca} ariaLabel="Chiffre d'affaires des 30 derniers jours" format={(v) => `${Math.round(v).toLocaleString("fr-FR")} ${sym}`} />
          : <TrendChart points={cases} color="#4f7fb0" ariaLabel="Casiers vendus des 30 derniers jours" format={(v) => `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} casiers`} />}
      </div>
    </div>
  );
}
