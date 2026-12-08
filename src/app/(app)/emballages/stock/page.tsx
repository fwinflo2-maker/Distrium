import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { formatMoney, formatQty } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { Filters, PageHeader, type SP } from "@/components/ui/list";

export const metadata: Metadata = { title: "Stock de vides" };

/** Situation des emballages (§ 7.4.3) : vides au dépôt, chez les clients, dus au brasseur. */
export default async function EmptiesStockPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("packaging");
  const sc = await scope(ctx, sp);
  const [packs, stocks, balances] = await Promise.all([
    ctx.db.packaging.findMany({ where: { returnable: true }, orderBy: { name: "asc" } }),
    ctx.db.packagingStock.findMany({ where: sc.depotWhere }),
    ctx.db.customerPackagingBalance.groupBy({ by: ["packagingId"], where: { quantity: { gt: 0 } }, _sum: { quantity: true } }),
  ]);
  const rows = packs.map((p) => {
    const st = stocks.filter((s) => s.packagingId === p.id);
    const empties = st.reduce((s, x) => s + Number(x.empties), 0), owed = st.reduce((s, x) => s + Number(x.owedToSupplier), 0);
    const atCustomers = Number(balances.find((b) => b.packagingId === p.id)?._sum.quantity ?? 0);
    return { p, empties, owed, atCustomers, gap: empties + atCustomers - owed };
  });
  return (
    <>
      <PageHeader title="Stock de vides" parent={{ label: "Emballages" }} sub="Le dû au brasseur doit être couvert par les vides au dépôt et ceux détenus par les clients ; un écart négatif signale des emballages perdus." />
      {!sc.fixed && sc.depots.length > 1 && <Filters sp={sp} selects={[{ name: "depot", label: "Dépôt", options: sc.depotOptions }]} />}
      <div className="panel overflow-x-auto">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">Emballage</th><th className="px-3 text-right font-medium">Vides au dépôt</th><th className="px-3 text-right font-medium">Chez les clients</th><th className="px-3 text-right font-medium">Dus au brasseur</th><th className="px-3 text-right font-medium">Écart</th><th className="px-5 text-right font-medium">Valeur des vides</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.p.id} className="border-b border-line last:border-0">
                <td className="px-5 py-2.5 font-medium">{r.p.name}</td>
                <td className="num px-3 text-right">{formatQty(r.empties)}</td><td className="num px-3 text-right">{formatQty(r.atCustomers)}</td><td className="num px-3 text-right">{formatQty(r.owed)}</td>
                <td className={`num px-3 text-right ${r.gap < 0 ? "font-semibold text-danger" : "text-ink-2"}`}>{r.gap > 0 ? "+" : ""}{formatQty(r.gap)}</td>
                <td className="num px-5 text-right">{formatMoney(r.empties * Number(r.p.depositPrice), sc.currency)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="px-5 py-10 text-center text-ink-3">Aucun emballage consigné dans le catalogue.</td></tr>}
          </tbody>
        </table>
      </div>
      {sc.filter && <p className="mt-3 text-[0.84rem] text-ink-3">Les soldes clients sont communs à tous les dépôts.</p>}
    </>
  );
}
