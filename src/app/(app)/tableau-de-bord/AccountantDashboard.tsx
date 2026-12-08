import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import StatTile from "@/components/charts/StatTile";
import { Empty } from "@/components/charts/BarList";
import { Panel, Table } from "./parts";

const n = (v: unknown) => Number(v ?? 0);

/** Comptable (§ 6.6) : mois en cours. */
export default async function AccountantDashboard() {
  const ctx = await pageCtx("dashboard");
  const sc = await scope(ctx);
  const from = new Date(Date.UTC(sc.today.getUTCFullYear(), sc.today.getUTCMonth(), 1));
  const month = { date: { gte: from }, ...sc.depotWhere };
  const [sales, payments, unpaid, entries, closed, statements, suppliers, cancelledSales, cancelledPurchases, cancelledPayments, users] = await Promise.all([
    ctx.db.sale.findMany({ where: { status: "VALIDATED", ...month }, select: { totalHT: true, totalVAT: true } }),
    ctx.db.payment.findMany({ where: { status: "VALIDATED", ...month }, select: { amount: true, mode: true } }),
    ctx.db.sale.findMany({ where: { status: "VALIDATED", paymentStatus: { not: "PAID" }, ...sc.depotWhere }, select: { date: true, totalDue: true, paid: true } }),
    ctx.db.cashEntry.findMany({ where: { status: "validated", ...month }, select: { kind: true, category: true, amount: true, chequeAmount: true, bankName: true } }),
    ctx.db.cashSession.findMany({ where: { closedAt: { gte: from }, ...sc.depotWhere }, select: { difference: true } }),
    ctx.db.rebateStatement.findMany({ where: { status: { not: "cancelled" } } }),
    ctx.db.supplier.findMany({ select: { id: true, name: true } }),
    ctx.db.sale.findMany({ where: { status: "CANCELLED", cancelledAt: { gte: from }, ...sc.depotWhere } }),
    ctx.db.purchase.findMany({ where: { status: "CANCELLED", cancelledAt: { gte: from }, ...sc.depotWhere } }),
    ctx.db.payment.findMany({ where: { status: "CANCELLED", cancelledAt: { gte: from }, ...sc.depotWhere } }),
    ctx.db.user.findMany({ select: { id: true, name: true } }),
  ]);
  const m = (v: number) => formatMoney(v, sc.currency);
  const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((a, x) => a + f(x), 0);
  const age = (d: Date) => Math.floor((sc.today.getTime() - d.getTime()) / 86400_000);
  const bands = [["0 à 7 jours", 0, 7], ["8 à 30 jours", 8, 30], ["31 à 60 jours", 31, 60], ["Plus de 60 jours", 61, Infinity]] as const;
  const banked = entries.filter((e) => e.bankName);
  const expenses = entries.filter((e) => e.kind === "out" && !e.bankName);
  const received = statements.filter((s) => s.direction === "received");
  const granted = statements.filter((s) => s.direction === "granted");
  const cancelled = [
    ...cancelledSales.map((d) => ["Vente", d] as const), ...cancelledPurchases.map((d) => ["Achat", d] as const), ...cancelledPayments.map((d) => ["Paiement", d] as const),
  ].sort((a, b) => (b[1].cancelledAt?.getTime() ?? 0) - (a[1].cancelledAt?.getTime() ?? 0));
  return (
    <>
      <header className="mb-7"><h1 className="text-[1.85rem] font-semibold tracking-[-0.03em]">Comptabilité</h1><p className="mt-1 text-ink-3">Mois en cours</p></header>
      <section className="kpi-grid grid-cols-2 xl:grid-cols-3">
        <StatTile label="CA HT du mois" value={m(sum(sales, (s) => n(s.totalHT)))} note={`TVA : ${m(sum(sales, (s) => n(s.totalVAT)))}`} />
        <StatTile label="Encaissements du mois" value={m(sum(payments.filter((p) => p.mode !== "credit"), (p) => n(p.amount)))} />
        <StatTile label="Créances totales" value={m(sum(unpaid, (s) => n(s.totalDue) - n(s.paid)))} />
        <StatTile label="Dépenses du mois" value={m(sum(expenses, (e) => n(e.amount)))} />
        <StatTile label="Écart de caisse cumulé" value={m(sum(closed, (c) => n(c.difference)))} />
        <StatTile label="TVA collectée" value={m(sum(sales, (s) => n(s.totalVAT)))} href="/rapports/R18" />
      </section>
      <section className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Âge des créances">
          <Table head={["Tranche", "Reste dû"]} align={["l", "r"]} rows={bands.map(([label, a, b]) => [label, m(sum(unpaid.filter((s) => age(s.date) >= a && age(s.date) <= b), (s) => n(s.totalDue) - n(s.paid)))])} />
        </Panel>
        <Panel title="Ristournes par brasseur">
          {received.length ? <Table head={["Brasseur", "Attendu", "Reçu", "Écart"]} align={["l", "r", "r", "r"]} rows={suppliers.filter((s) => received.some((r) => r.partyId === s.id)).map((s) => {
            const l = received.filter((r) => r.partyId === s.id), a = sum(l, (r) => n(r.amount)), b = sum(l, (r) => n(r.settled));
            return [s.name, m(a), m(b), m(a - b)];
          })} /> : <Empty text="Aucun relevé calculé." />}
        </Panel>
        <Panel title="Ristournes accordées">
          <Table head={["Étape", "Montant"]} align={["l", "r"]} rows={[
            ["Calculées, à valider", m(sum(granted.filter((r) => r.status === "calculated"), (r) => n(r.amount)))],
            ["Validées, à régler", m(sum(granted.filter((r) => r.status === "validated" || r.status === "partially_settled"), (r) => n(r.amount) - n(r.settled)))],
            ["Réglées", m(sum(granted, (r) => n(r.settled)))],
          ]} />
        </Panel>
        <Panel title="Banque et espèces du mois">
          <Table head={["Flux", "Montant"]} align={["l", "r"]} rows={[
            ["Encaissé en espèces", m(sum(payments.filter((p) => p.mode === "cash"), (p) => n(p.amount)))],
            ["Versé en banque (espèces)", m(sum(banked, (e) => n(e.amount) - n(e.chequeAmount)))],
            ["Versé en banque (chèques)", m(sum(banked, (e) => n(e.chequeAmount)))],
          ]} />
        </Panel>
      </section>
      <section className="mt-4">
        <Panel title="Documents annulés ce mois">
          {cancelled.length ? <Table head={["Document", "N°", "Annulé le", "Par", "Motif"]} rows={cancelled.map(([kind, d]) => [kind, d.number ?? "—", d.cancelledAt ? formatDate(d.cancelledAt) : "—", users.find((u) => u.id === d.cancelledById)?.name ?? "—", d.cancelReason ?? "—"])} /> : <Empty text="Aucun document annulé ce mois." />}
        </Panel>
      </section>
    </>
  );
}
