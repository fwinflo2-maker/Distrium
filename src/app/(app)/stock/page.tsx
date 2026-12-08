import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { formatMoney, formatQty } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { Filters, Flash, PageHeader, one, type SP } from "@/components/ui/list";
import TableExport from "@/components/ui/TableExport";

export const metadata: Metadata = { title: "État du stock" };

/** État du stock (§ 7.7.1) : principal, frigo, en commande, seuil, valeur et jours de couverture. */
export default async function StockPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("stock");
  const sc = await scope(ctx, sp);
  const q = one(sp, "q"), cat = one(sp, "categorie"), alert = one(sp, "alerte");
  const since = new Date(Date.now() - 30 * 86400_000);
  const [articles, categories, sold, ordered] = await Promise.all([
    ctx.db.article.findMany({ where: { active: true, ...(cat && { categoryId: cat }), ...(q && { OR: [{ name: { contains: q } }, { code: { contains: q } }] }) }, orderBy: { name: "asc" }, include: { category: { select: { name: true } }, stocks: { where: sc.depotWhere } } }),
    ctx.db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    ctx.db.stockMovement.groupBy({ by: ["articleId"], where: { ...sc.depotWhere, type: "sale", createdAt: { gte: since } }, _sum: { quantity: true } }),
    ctx.db.purchaseLine.groupBy({ by: ["articleId"], where: { purchase: { ...sc.depotWhere, status: "DRAFT" } }, _sum: { qtyOrdered: true, qtyReceived: true } }),
  ]);
  const rows = articles.map((a) => {
    const main = a.stocks.reduce((s, x) => s + Number(x.quantity), 0), fridge = a.stocks.reduce((s, x) => s + Number(x.fridgeQty), 0);
    const total = main + fridge, threshold = Number(a.alertThreshold);
    const perDay = -Number(sold.find((x) => x.articleId === a.id)?._sum.quantity ?? 0) / 30;
    const o = ordered.find((x) => x.articleId === a.id)?._sum;
    const onOrder = Math.max(Number(o?.qtyOrdered ?? 0), Number(o?.qtyReceived ?? 0));
    return { a, main, fridge, total, onOrder, threshold, value: total * Number(a.purchasePrice), days: perDay > 0 ? Math.floor(total / perDay) : null, low: total <= threshold, out: total <= 0 };
  }).filter((r) => alert === "rupture" ? r.out : alert === "seuil" ? r.low : true);
  const total = rows.reduce((s, r) => s + r.value, 0);
  const low = rows.filter((r) => r.low).length;
  return (
    <>
      <PageHeader title="État du stock" parent={{ label: "Stock" }} sub={`${sc.filter ? sc.depotName(sc.filter) : "Tous les dépôts"} · valeur au prix d'achat ${formatMoney(total, sc.currency)} · ${low} article(s) sous le seuil`} />
      <Flash sp={sp} />
      <Filters sp={sp} placeholder="Article ou code" selects={[
        ...(sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]),
        { name: "categorie", label: "Catégorie", options: categories.map((c) => ({ value: c.id, label: c.name })) },
        { name: "alerte", label: "Alerte", options: [{ value: "seuil", label: "Sous le seuil" }, { value: "rupture", label: "En rupture" }] },
      ]} />
      <div className="panel overflow-x-auto">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3">
            <th className="px-5 py-2.5 font-medium">Article</th><th className="px-3 font-medium">Catégorie</th><th className="px-3 text-right font-medium">Principal</th>{sc.cfg.stock.fridgeEnabled && <th className="px-3 text-right font-medium">Frigo</th>}<th className="px-3 text-right font-medium">Total</th><th className="px-3 text-right font-medium">En commande</th><th className="px-3 text-right font-medium">Seuil</th><th className="px-3 text-right font-medium">Valeur</th><th className="px-5 text-right font-medium">Couverture</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.a.id} className="border-b border-line last:border-0">
                <td className="px-5 py-2.5"><span className="font-medium">{r.a.name}</span> <span className="text-ink-3">{r.a.code}</span></td>
                <td className="px-3 text-ink-2">{r.a.category.name}</td>
                <td className="num px-3 text-right">{formatQty(r.main)}</td>{sc.cfg.stock.fridgeEnabled && <td className="num px-3 text-right">{r.fridge ? formatQty(r.fridge) : <span className="text-ink-3">—</span>}</td>}
                <td className={`num px-3 text-right font-semibold ${r.out ? "text-danger" : r.low ? "text-warning" : ""}`}>{formatQty(r.total)}</td>
                <td className="num px-3 text-right">{r.onOrder ? formatQty(r.onOrder) : <span className="text-ink-3">—</span>}</td>
                <td className="num px-3 text-right text-ink-2">{formatQty(r.threshold)}</td>
                <td className="num px-3 text-right">{formatMoney(r.value, sc.currency)}</td>
                <td className={`num px-5 text-right ${r.days != null && r.days < 3 ? "font-medium text-danger" : "text-ink-2"}`}>{r.days == null ? "—" : `${r.days} j`}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={9} className="px-5 py-10 text-center text-ink-3">Aucun article pour ces critères.</td></tr>}
          </tbody>
        </table>
        <div className="flex items-center justify-between border-t border-line px-5 py-2 text-[0.84rem] text-ink-3"><span>Couverture : jours de vente restants au rythme des 30 derniers jours.</span><TableExport name="etat-du-stock" /></div>
      </div>
    </>
  );
}
