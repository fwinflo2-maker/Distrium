import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/flows";
import { METHODS, PERIODS, STATUSES, type Method, type Period } from "@/lib/rebates";
import { scope } from "@/lib/services/scope";
import type { StatementDetail } from "@/lib/services/rebates";
import { Card, Flash, PageHeader, Pill, type SP } from "@/components/ui/list";
import DocAction from "@/components/ui/DocAction";
import { SettleForm } from "../Forms";
import { TONE } from "../StatementList";
import { statementAction } from "../actions";

export const metadata: Metadata = { title: "Relevé de ristourne" };

export default async function StatementPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx("rebates");
  const sc = await scope(ctx);
  const s = await ctx.db.rebateStatement.findFirst({ where: { id } });
  if (!s) notFound();
  const granted = s.direction === "granted";
  const own = ctx.has("customers.own");
  const party = granted
    ? await ctx.db.customer.findFirst({ where: { id: s.partyId, ...(own && { salesRepId: ctx.s.uid }) }, select: { id: true, name: true } })
    : own ? null : await ctx.db.supplier.findFirst({ where: { id: s.partyId }, select: { id: true, name: true } });
  if (!party) notFound();
  const cash = await ctx.db.cashSession.findFirst({ where: { closedAt: null, ...(ctx.s.depotId && { depotId: ctx.s.depotId }) } });
  const d = s.detail as unknown as StatementDetail;
  const articles = granted ? await ctx.db.article.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [];
  const m = (v: number) => formatMoney(v, sc.currency);
  const rest = Number(s.amount) - Number(s.settled);
  const open = s.status === "validated" || s.status === "partially_settled";
  const back = granted ? { label: "Relevés à reverser", href: "/ristournes/reverser" } : { label: "Relevés à recevoir", href: "/ristournes" };
  const percent = d.rule.method === "percent" || (d.rule.method === "tiers" && d.rule.basis === "amount");
  return (
    <>
      <PageHeader title={party.name} parent={back}
        sub={<span className="flex flex-wrap items-center gap-2"><Pill tone={TONE[s.status]}>{STATUSES[s.status]}</Pill> {formatDate(s.periodStart)} – {formatDate(s.periodEnd)} · {d.rule.name}</span>}
        actions={<>
          <Link href={`/impression/ristourne/${s.id}`} target="_blank" className="btn btn-secondary">Imprimer</Link>
          {s.status === "calculated" && ctx.has("rebates.manage") && Number(s.amount) > 0 && <DocAction action={statementAction} hidden={{ id, op: "validate" }} label="Valider le relevé" tone="primary" confirm="Valider ce relevé ? Son montant sera figé." />}
        </>} />
      <Flash sp={sp} />
      {s.needsRecalc && <p className="mb-6 rounded-[var(--radius-ui)] bg-warning-soft px-4 py-3 text-warning">Un document de la période a été annulé après le calcul : relancez le calcul de la période pour vérifier ce relevé.</p>}
      {d.blocked && <p className="mb-6 rounded-[var(--radius-ui)] bg-warning-soft px-4 py-3 text-warning">Ristourne non due : {d.blocked}.</p>}
      {d.cancelReason && <p className="mb-6 rounded-[var(--radius-ui)] bg-danger-soft px-4 py-3 text-danger">Annulé : {d.cancelReason}</p>}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <Card title="Calcul détaillé" sub={`${METHODS[d.rule.method as Method]} · ${PERIODS[d.rule.period as Period]}${d.progress != null ? ` · objectif atteint à ${formatQty(d.progress, 1)} %` : ""}`}>
            <table className="w-full text-[0.92rem]">
              <thead><tr className="border-b border-line text-left text-[0.8rem] text-ink-3"><th className="py-2 font-medium">Élément</th><th className="py-2 text-right font-medium">Base</th><th className="py-2 text-right font-medium">Valeur</th><th className="py-2 text-right font-medium">Montant</th></tr></thead>
              <tbody>{d.lines.map((l, i) => <tr key={i} className="border-b border-line last:border-0"><td className="py-2.5">{l.label}</td><td className="num text-right">{formatQty(l.base)}</td><td className="num text-right">{percent ? `${formatQty(l.value, 2)} %` : m(l.value)}</td><td className="num text-right font-medium">{m(l.amount)}</td></tr>)}</tbody>
            </table>
          </Card>
          <Card title={granted ? "Règlements" : "Versements du brasseur"} sub={d.settlements?.length ? undefined : "Aucun règlement enregistré."}>
            {!!d.settlements?.length && <ul className="divide-y divide-line text-[0.92rem]">{d.settlements.map((x, i) => (
              <li key={i} className="flex justify-between gap-3 py-2.5"><span>{formatDate(new Date(x.date))} · {x.mode === "credit" ? "Avoir client" : x.mode === "goods" ? "Marchandise" : PAYMENT_MODES[x.mode] ?? x.mode}{x.reference && ` · ${x.reference}`}{x.note && ` · ${x.note}`}</span><span className="num">{m(x.amount)}</span></li>))}</ul>}
            {d.gapNote && <p className="mt-3 text-[0.9rem] text-ink-2">Écart justifié : {d.gapNote}</p>}
          </Card>
        </div>
        <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
          <div className="panel p-5 text-[0.92rem]">
            <div className="flex items-baseline justify-between"><span className="font-semibold">{granted ? "À reverser" : "Attendu"}</span><span className="figure num text-[1.5rem] font-semibold">{m(Number(s.amount))}</span></div>
            <dl className="mt-3 space-y-1.5"><div className="flex justify-between"><dt className="text-ink-2">Volume</dt><dd className="num">{formatQty(s.volume)}</dd></div><div className="flex justify-between"><dt className="text-ink-2">{granted ? "Réglé" : "Reçu"}</dt><dd className="num">{m(Number(s.settled))}</dd></div><div className="flex justify-between font-semibold"><dt>{granted ? "Reste" : "Écart"}</dt><dd className="num">{m(rest)}</dd></div></dl>
          </div>
          {open && ctx.has("rebates.settle") && <div className="panel p-5"><h2 className="mb-3 font-semibold">Régler</h2><SettleForm id={id} rest={Math.max(0, rest)} granted={granted} cashOpen={!!cash} articles={articles} /></div>}
          {s.status !== "cancelled" && Number(s.settled) === 0 && ctx.has("rebates.manage") && <div className="panel flex flex-wrap gap-2 p-5"><DocAction action={statementAction} hidden={{ id, op: "cancel" }} label="Annuler le relevé" tone="danger" reason="Motif de l'annulation" /></div>}
        </aside>
      </div>
    </>
  );
}
