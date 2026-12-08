import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { computeRebate, periodBounds, projection, sumVolume, type Period } from "@/lib/rebates";
import { linesFor, loadLines, ruleCalc } from "@/lib/services/rebates";
import { scope } from "@/lib/services/scope";
import { PageHeader } from "@/components/ui/list";

export const metadata: Metadata = { title: "Progression des objectifs" };

/** Pour chaque règle à objectif : volume atteint, % et projection en fin de période (§ 7.11). */
export default async function ProgressPage() {
  const ctx = await pageCtx("rebates");
  const sc = await scope(ctx);
  const rules = await ctx.db.rebateRule.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } });
  const own = ctx.has("customers.own");
  const cards = await Promise.all(rules.filter((r) => r.method === "target" && !(own && r.direction === "received")).map(async (r) => {
    const { start, end } = periodBounds(r.period === "operation" ? "monthly" : (r.period as Period), sc.today);
    const lines = linesFor(r, rules, await loadLines(prisma, ctx.s.tid, r.direction, start, end));
    const res = computeRebate(ruleCalc(r), sumVolume(lines), sc.decimals);
    const target = Number(r.target ?? 0);
    const proj = projection(res.volume, start, end, sc.today);
    return { r, start, end, res, target, proj, daysLeft: Math.max(0, Math.round((end.getTime() - sc.today.getTime()) / 86400_000)) };
  }));
  const unit = (basis: string, v: number) => (basis === "amount" ? formatMoney(v, sc.currency) : `${formatQty(v)} casiers`);
  return (
    <>
      <PageHeader title="Progression des objectifs" parent={{ label: "Ristournes" }} sub={`Au ${formatDate(sc.today)}, sur les documents validés.`} />
      {cards.length === 0 && <p className="panel p-8 text-center text-ink-3">Aucune règle à objectif active. Créez-en une dans « Règles ».</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {cards.map(({ r, start, end, res, target, proj, daysLeft }) => { const pct = res.progress ?? 0; const reached = res.volume >= target; const willReach = proj >= target; return (
          <section key={r.id} className="panel p-5">
            <h2 className="font-semibold">{r.name}</h2>
            <p className="text-[0.86rem] text-ink-3">{formatDate(start)} – {formatDate(end)} · prime de {formatMoney(Number(r.value), sc.currency)}</p>
            <div className="mt-4 flex items-baseline justify-between"><span className="figure num">{formatQty(pct, 1)} %</span><span className="num text-[0.92rem] text-ink-2">{unit(r.basis, res.volume)} sur {unit(r.basis, target)}</span></div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-layer-2" role="progressbar" aria-valuenow={Math.min(100, pct)} aria-valuemin={0} aria-valuemax={100}><div className={`h-full rounded-full ${reached ? "bg-brand-bright" : willReach ? "bg-brand" : "bg-warning"}`} style={{ width: `${Math.min(100, pct)}%` }} /></div>
            <p className={`mt-3 text-[0.9rem] ${reached || willReach ? "text-success" : "text-warning"}`}>
              {reached ? "Objectif atteint." : `Il manque ${unit(r.basis, target - res.volume)} avec ${daysLeft} jour(s) restant(s). Au rythme actuel : ${unit(r.basis, proj)}${willReach ? ", l'objectif sera atteint." : ", l'objectif ne sera pas atteint."}`}
            </p>
          </section>); })}
      </div>
    </>
  );
}
