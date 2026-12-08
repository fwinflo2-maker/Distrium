import type { Metadata } from "next";
import Link from "next/link";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/flows";
import { iso, scope } from "@/lib/services/scope";
import { PageHeader, one, type SP } from "@/components/ui/list";
import TableExport from "@/components/ui/TableExport";

export const metadata: Metadata = { title: "Brouillard de caisse" };

/** Brouillard (§ 7.8.4) : pour une date et un dépôt, chaque mouvement dans l'ordre, totaux par mode, théorique, compté, écart. */
export default async function CashJournalPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("cash");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home ?? "";
  const day = /^\d{4}-\d{2}-\d{2}$/.test(one(sp, "date")) ? new Date(one(sp, "date") + "T00:00:00Z") : sc.today;
  const next = new Date(day.getTime() + 86400_000);
  const [sessions, payments, entries] = await Promise.all([
    ctx.db.cashSession.findMany({ where: { depotId, openedAt: { lt: new Date(next.getTime() - 3600_000) }, OR: [{ closedAt: null }, { closedAt: { gte: new Date(day.getTime() - 3600_000) } }] }, orderBy: { openedAt: "asc" } }),
    ctx.db.payment.findMany({ where: { depotId, date: day, status: "VALIDATED" }, orderBy: { createdAt: "asc" }, include: { customer: { select: { name: true } } } }),
    ctx.db.cashEntry.findMany({ where: { depotId, date: day, status: { not: "cancelled" } }, orderBy: { createdAt: "asc" } }),
  ]);
  const m = (v: number) => formatMoney(v, sc.currency);
  type Mv = { at: Date; doc: string; href?: string; label: string; mode: string; inn: number; out: number };
  const moves: Mv[] = [
    ...payments.map((p) => ({ at: p.createdAt, doc: p.number ?? "", href: `/encaissements/${p.id}`, label: `Paiement ${p.customer.name}`, mode: p.mode, inn: Number(p.amount), out: 0 })),
    ...entries.filter((e) => e.kind !== "out" || e.status === "validated").map((e) => ({ at: e.createdAt, doc: e.number ?? "", label: e.label, mode: e.mode, inn: e.kind === "in" ? Number(e.amount) : 0, out: e.kind === "in" ? 0 : Number(e.amount) })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const opening = sessions.length ? Number(sessions[0].openingFloat) : 0;
  let run = opening;
  const byMode: Record<string, number> = {};
  for (const x of moves) byMode[x.mode] = (byMode[x.mode] ?? 0) + x.inn - x.out;
  const closed = sessions.filter((s) => s.closedAt);
  const counted = closed.reduce((s, x) => s + Number(x.counted ?? 0), 0);
  const expectedCash = moves.filter((x) => x.mode === "cash").reduce((s, x) => s + x.inn - x.out, opening);
  return (
    <>
      <PageHeader title="Brouillard de caisse" parent={{ label: "Caisse" }} sub={`${sc.depotName(depotId)} · ${formatDate(day)}`}
        actions={<form className="flex flex-wrap gap-2 print:hidden">
          {!sc.fixed && sc.depots.length > 1 && <select name="depot" defaultValue={depotId} className="input !min-h-10 !w-auto">{sc.depots.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}
          <input type="date" name="date" defaultValue={iso(day)} className="input !min-h-10 !w-auto" aria-label="Date" />
          <button className="btn btn-secondary !min-h-10">Afficher</button>
        </form>} />
      <div className="panel overflow-hidden">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">Heure</th><th className="px-3 py-2.5 font-medium">Document</th><th className="px-3 py-2.5 font-medium">Libellé</th><th className="px-3 py-2.5 font-medium">Mode</th><th className="px-3 py-2.5 text-right font-medium">Entrée</th><th className="px-3 py-2.5 text-right font-medium">Sortie</th><th className="px-5 py-2.5 text-right font-medium">Solde espèces</th></tr></thead>
          <tbody>
            <tr className="border-b border-line"><td className="px-5 py-2.5" colSpan={6}>Solde d&apos;ouverture</td><td className="num px-5 text-right font-medium">{m(opening)}</td></tr>
            {moves.map((x, i) => { if (x.mode === "cash") run += x.inn - x.out; return (
              <tr key={i} className="border-b border-line last:border-0">
                <td className="num px-5 py-2.5">{x.at.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Brazzaville" })}</td>
                <td className="px-3 font-mono text-[0.82rem]">{x.href ? <Link href={x.href} className="text-brand hover:underline">{x.doc}</Link> : x.doc}</td>
                <td className="px-3">{x.label}</td><td className="px-3 text-ink-2">{PAYMENT_MODES[x.mode] ?? x.mode}</td>
                <td className="num px-3 text-right">{x.inn ? m(x.inn) : ""}</td><td className="num px-3 text-right">{x.out ? m(x.out) : ""}</td>
                <td className="num px-5 text-right">{x.mode === "cash" ? m(run) : ""}</td>
              </tr>); })}
            {moves.length === 0 && <tr><td colSpan={7} className="px-5 py-10 text-center text-ink-3">Aucun mouvement ce jour-là.</td></tr>}
          </tbody>
        </table>
        <div className="flex justify-end border-t border-line px-5 py-2"><TableExport name={`brouillard-${iso(day)}`} /></div>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="panel p-5"><h2 className="mb-3 font-semibold">Totaux par mode de paiement</h2>
          <ul className="space-y-1.5 text-[0.92rem]">{Object.entries(byMode).map(([k, v]) => <li key={k} className="flex justify-between"><span>{PAYMENT_MODES[k] ?? k}</span><span className="num">{m(v)}</span></li>)}</ul>
        </section>
        <section className="panel p-5 text-[0.94rem]"><h2 className="mb-3 font-semibold">Contrôle des espèces</h2>
          <dl className="space-y-1.5">
            <div className="flex justify-between"><dt>Solde théorique</dt><dd className="num">{m(expectedCash)}</dd></div>
            <div className="flex justify-between"><dt>Solde compté</dt><dd className="num">{closed.length ? m(counted) : "caisse non clôturée"}</dd></div>
            {closed.length > 0 && <div className={`flex justify-between font-semibold ${counted - expectedCash === 0 ? "text-success" : "text-danger"}`}><dt>Écart</dt><dd className="num">{m(counted - expectedCash)}</dd></div>}
          </dl>
        </section>
      </div>
    </>
  );
}
