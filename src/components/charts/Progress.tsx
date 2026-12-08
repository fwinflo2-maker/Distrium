/** Progression vers un objectif : barre + pourcentage + statut en texte. */
export default function Progress({ label, pct, sub, right }: { label: string; pct: number; sub?: string; right?: string }) {
  const p = Math.max(0, Math.min(100, pct));
  const s = pct >= 100 ? ["Atteint", "bg-success-soft text-success"] : pct >= 80 ? ["En bonne voie", "bg-warning-soft text-warning"] : ["À risque", "bg-danger-soft text-danger"];
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{label}</span>
        <span className="num font-medium text-ink-2">{pct.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %</span>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-layer-2">
        <div className="h-full rounded-full bg-brand" style={{ width: `${p}%` }} />
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[0.82rem] text-ink-3">
        <span>{sub}</span>
        <span className="flex items-center gap-2">{right}<span className={`pill ${s[1]}`}>{s[0]}</span></span>
      </div>
    </div>
  );
}
