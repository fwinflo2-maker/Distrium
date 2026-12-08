import Sparkline from "./Sparkline";

/**
 * Cellule d'indicateur : libellé · chiffre éditorial · variation (signe + texte, jamais la couleur seule) · tendance.
 * À placer dans un conteneur `.kpi-grid` : les cellules partagent une surface et des filets.
 */
export default function StatTile({ label, value, unit, delta, deltaLabel, upIsGood = true, note, trend, href }: {
  label: string; value: string; unit?: string; delta?: number | null; deltaLabel?: string; upIsGood?: boolean; note?: string; trend?: number[]; href?: string;
}) {
  const good = delta == null || delta === 0 ? null : (delta > 0) === upIsGood;
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="label">{label}</span>
        {href && (
          <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5.5 10.5l5-5M6 5.5h4.5V10" /></svg>
        )}
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-1.5">
          <span className="figure">{value}</span>
          {unit && <span className="text-[0.88rem] font-medium text-ink-3">{unit}</span>}
        </div>
        {trend && trend.length > 1 && <Sparkline values={trend} />}
      </div>
      <div className="mt-3 flex min-h-5 flex-wrap items-center gap-x-2 text-[0.82rem] text-ink-3">
        {delta != null && (
          <span className={`num inline-flex items-center gap-1 rounded-md px-1.5 py-px font-semibold ${good === null ? "bg-layer-2 text-ink-2" : good ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
            <span aria-hidden>{delta > 0 ? "↑" : delta < 0 ? "↓" : "="}</span>
            {delta > 0 ? "+" : ""}{delta.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %
          </span>
        )}
        {(deltaLabel || note) && <span>{deltaLabel ?? note}</span>}
      </div>
    </>
  );
  return href ? (
    <a href={href} className="group block p-5 transition-colors hover:!bg-layer-2">{body}</a>
  ) : <div className="p-5">{body}</div>;
}
