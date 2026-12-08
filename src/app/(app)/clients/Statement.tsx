import Link from "next/link";
import type { Ctx } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/flows";
import type { StatementDetail } from "@/lib/services/rebates";
import TableExport from "@/components/ui/TableExport";

const n = (v: unknown) => (v == null ? 0 : Number(v));

/**
 * Relevé de compte (§ 7.3) : solde d'ouverture, ventes au débit, paiements et remboursements de caution
 * en avoir au crédit, solde progressif. Les paiements « par avoir » ne sont pas repris (l'avoir l'a déjà été).
 */
export async function Statement({ ctx, customerId, from, to, currency }: { ctx: Ctx; customerId: string; from: Date; to: Date; currency: string }) {
  const [sales, payments, refunds, rebates] = await Promise.all([
    ctx.db.sale.findMany({ where: { customerId, status: "VALIDATED", date: { lt: to } }, select: { id: true, number: true, date: true, totalDue: true, rebateDeducted: true, createdAt: true } }),
    ctx.db.payment.findMany({ where: { customerId, status: "VALIDATED", mode: { not: "credit" }, date: { lt: to } }, select: { id: true, number: true, date: true, amount: true, mode: true, createdAt: true } }),
    ctx.db.packagingReturn.findMany({ where: { customerId, status: "VALIDATED", refundMode: "credit", refundAmount: { gt: 0 }, date: { lt: to } }, select: { id: true, number: true, date: true, refundAmount: true, createdAt: true } }),
    ctx.db.rebateStatement.findMany({ where: { direction: "granted", partyId: customerId, settled: { gt: 0 } } }),
  ]);
  type L = { date: Date; at: Date; doc: string; href: string; label: string; debit: number; credit: number };
  const all: L[] = [
    ...sales.map((s) => ({ date: s.date, at: s.createdAt, doc: s.number ?? "", href: `/ventes/${s.id}`, label: "Vente", debit: n(s.totalDue) + n(s.rebateDeducted), credit: 0 })),
    ...payments.map((p) => ({ date: p.date, at: p.createdAt, doc: p.number ?? "", href: `/encaissements/${p.id}`, label: `Paiement · ${PAYMENT_MODES[p.mode] ?? p.mode}`, debit: 0, credit: n(p.amount) })),
    ...refunds.map((r) => ({ date: r.date, at: r.createdAt, doc: r.number ?? "", href: `/emballages/retour/${r.id}`, label: "Caution rendue en avoir", debit: 0, credit: n(r.refundAmount) })),
    // Seules les ristournes réglées en avoir touchent le compte ; en espèces, elles passent par la caisse.
    ...rebates.flatMap((r) => ((r.detail as unknown as StatementDetail).settlements ?? [])
      .filter((s) => s.mode === "credit" && new Date(s.date) < to)
      .map((s) => ({ date: new Date(s.date), at: r.createdAt, doc: "Relevé", href: `/ristournes/${r.id}`, label: "Ristourne en avoir", debit: 0, credit: s.amount }))),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || a.at.getTime() - b.at.getTime());
  const before = all.filter((l) => l.date < from), lines = all.filter((l) => l.date >= from);
  const opening = before.reduce((s, l) => s + l.debit - l.credit, 0);
  let run = opening;
  const m = (v: number) => formatMoney(v, currency);
  const debit = lines.reduce((s, l) => s + l.debit, 0), credit = lines.reduce((s, l) => s + l.credit, 0);
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-[0.92rem]">
        <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">Date</th><th className="px-3 font-medium">Document</th><th className="px-3 font-medium">Libellé</th><th className="px-3 text-right font-medium">Débit</th><th className="px-3 text-right font-medium">Crédit</th><th className="px-5 text-right font-medium">Solde</th></tr></thead>
        <tbody>
          <tr className="border-b border-line"><td className="num px-5 py-2.5">{formatDate(from)}</td><td className="px-3" colSpan={4}>Solde d&apos;ouverture</td><td className="num px-5 text-right font-medium">{m(opening)}</td></tr>
          {lines.map((l, i) => { run += l.debit - l.credit; return (
            <tr key={i} className="border-b border-line last:border-0">
              <td className="num px-5 py-2.5">{formatDate(l.date)}</td>
              <td className="px-3 font-mono text-[0.82rem]"><Link href={l.href} className="text-brand hover:underline">{l.doc}</Link></td>
              <td className="px-3">{l.label}</td>
              <td className="num px-3 text-right">{l.debit ? m(l.debit) : ""}</td><td className="num px-3 text-right">{l.credit ? m(l.credit) : ""}</td>
              <td className={`num px-5 text-right ${run < 0 ? "text-success" : ""}`}>{m(run)}</td>
            </tr>); })}
          {lines.length === 0 && <tr><td colSpan={6} className="px-5 py-8 text-center text-ink-3">Aucun mouvement sur cette période.</td></tr>}
        </tbody>
        <tfoot><tr className="border-t border-line bg-layer-2/60 font-semibold"><td className="px-5 py-2.5" colSpan={3}>Totaux · solde au {formatDate(new Date(to.getTime() - 86400_000))}</td><td className="num px-3 text-right">{m(debit)}</td><td className="num px-3 text-right">{m(credit)}</td><td className={`num px-5 text-right ${run > 0 ? "text-danger" : "text-success"}`}>{m(run)}</td></tr></tfoot>
      </table>
      <div className="flex items-center justify-between border-t border-line px-5 py-2 text-[0.84rem] text-ink-3"><span>Solde positif : le client doit ; négatif : il dispose d&apos;un avoir.</span><TableExport name="releve-de-compte" /></div>
    </div>
  );
}

/** Bornes du relevé : ?du= & ?au= ; par défaut le mois en cours. */
export function statementRange(du: string, au: string, today: Date) {
  const ok = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const from = ok(du) ? new Date(du + "T00:00:00Z") : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const last = ok(au) ? new Date(au + "T00:00:00Z") : today;
  return { from, to: new Date(last.getTime() + 86400_000), du: from.toISOString().slice(0, 10), au: last.toISOString().slice(0, 10) };
}
