import Link from "next/link";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import StatTile from "@/components/charts/StatTile";
import { Empty } from "@/components/charts/BarList";
import { Panel, Table } from "./parts";

const n = (v: unknown) => Number(v ?? 0);

/** Commercial (§ 6.4) : uniquement ses propres clients. */
export default async function SalesDashboard() {
  const ctx = await pageCtx("dashboard");
  const sc = await scope(ctx);
  const monthStart = new Date(Date.UTC(sc.today.getUTCFullYear(), sc.today.getUTCMonth(), 1));
  const limit = new Date(sc.today.getTime() - sc.cfg.sales.inactiveCustomerDays * 86400_000);
  const customers = await ctx.db.customer.findMany({
    where: { salesRepId: ctx.s.uid, isWalkIn: false }, orderBy: { name: "asc" },
    include: { sales: { where: { status: { in: ["VALIDATED", "DRAFT"] } } }, packagingBalances: true },
  });
  const rows = customers.map((c) => {
    const valid = c.sales.filter((s) => s.status === "VALIDATED");
    const month = valid.filter((s) => s.date >= monthStart);
    return {
      id: c.id, name: c.name,
      last: valid.reduce<Date | null>((a, s) => (!a || s.date > a ? s.date : a), null),
      month: month.reduce((a, s) => a + n(s.totalTTC), 0),
      due: valid.reduce((a, s) => a + n(s.totalDue) - n(s.paid), 0),
      empties: c.packagingBalances.reduce((a, b) => a + n(b.quantity), 0),
      drafts: c.sales.filter((s) => s.status === "DRAFT"),
    };
  });
  const sum = (k: "month" | "due" | "empties") => rows.reduce((a, r) => a + r[k], 0);
  const idle = rows.filter((r) => !r.last || r.last < limit);
  const drafts = rows.flatMap((r) => r.drafts.map((d) => ({ ...d, name: r.name })));
  const m = (v: number) => formatMoney(v, sc.currency);
  const link = (r: { id: string; name: string }) => <Link href={`/clients/${r.id}`} className="font-medium hover:underline">{r.name}</Link>;
  return (
    <>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[1.85rem] font-semibold tracking-[-0.03em]">Mes clients</h1>
        <Link href="/ventes/nouvelle" className="btn btn-primary">Nouvelle vente</Link>
      </header>
      <section className="kpi-grid grid-cols-2 xl:grid-cols-4">
        <StatTile label="Mes ventes du mois" value={m(sum("month"))} />
        <StatTile label="Clients actifs ce mois" value={String(rows.filter((r) => r.month > 0).length)} note={`sur ${rows.length} clients`} />
        <StatTile label="Créances de mes clients" value={m(sum("due"))} />
        <StatTile label="Emballages dehors" value={formatQty(sum("empties"), 0)} />
      </section>
      <section className="mt-4">
        <Panel title="Mes clients">
          {rows.length ? <Table head={["Client", "Dernière commande", "CA du mois", "Créance", "Vides dus"]} align={["l", "l", "r", "r", "r"]}
            rows={rows.map((r) => [link(r), r.last ? formatDate(r.last) : "—", m(r.month), r.due > 0 ? m(r.due) : "—", formatQty(r.empties, 0)])} /> : <Empty text="Aucun client ne vous est attribué." />}
        </Panel>
      </section>
      <section className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title={`Sans commande depuis plus de ${sc.cfg.sales.inactiveCustomerDays} jours`}>
          {idle.length ? <Table head={["Client", "Dernière commande"]} rows={idle.map((r) => [link(r), r.last ? formatDate(r.last) : "Jamais"])} /> : <Empty text="Tous vos clients ont commandé récemment." />}
        </Panel>
        <Panel title="Commandes en attente de validation">
          {drafts.length ? <Table head={["Client", "Date", "Montant"]} align={["l", "l", "r"]} rows={drafts.map((d) => [<Link key="l" href={`/ventes/${d.id}`} className="font-medium hover:underline">{d.name}</Link>, formatDate(d.date), m(n(d.totalTTC))])} /> : <Empty text="Aucune commande en attente." />}
        </Panel>
      </section>
    </>
  );
}
