import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { formatMoney, formatQty } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { Flash, PageHeader, type SP } from "@/components/ui/list";
import { FridgeForm } from "../StockForms";

export const metadata: Metadata = { title: "Stock frigo" };

export default async function FridgePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("stock");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home ?? "";
  if (!sc.cfg.stock.fridgeEnabled) return <PageHeader title="Stock frigo" parent={{ label: "Stock" }} sub="Le stock frigo est désactivé (Paramètres › Ventes, caisse et stock)." />;
  const articles = await ctx.db.article.findMany({ where: { active: true, fridgeSellable: true }, orderBy: { name: "asc" }, include: { stocks: { where: { depotId } } } });
  const rows = articles.map((a) => ({ id: a.id, name: a.name, code: a.code, main: Number(a.stocks[0]?.quantity ?? 0), fridge: Number(a.stocks[0]?.fridgeQty ?? 0), price: Number(a.retailPrice ?? a.wholesalePrice) }));
  return (
    <>
      <PageHeader title="Stock frigo" parent={{ label: "Stock" }} sub={`${sc.depotName(depotId)} · les ventes « frigo » puisent dans ce stock.`} />
      <Flash sp={sp} />
      {ctx.has("stock.adjust") && rows.length > 0 && <section className="panel mb-6 p-5"><h2 className="mb-3 font-semibold">Transférer</h2><FridgeForm depotId={depotId} articles={rows} /></section>}
      <div className="panel overflow-hidden">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">Article</th><th className="px-3 text-right font-medium">Stock principal</th><th className="px-3 text-right font-medium">Au frigo</th><th className="px-5 text-right font-medium">Valeur frigo (prix de détail)</th></tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r.id} className="border-b border-line last:border-0"><td className="px-5 py-2.5"><span className="font-medium">{r.name}</span> <span className="text-ink-3">{r.code}</span></td><td className="num px-3 text-right">{formatQty(r.main)}</td><td className="num px-3 text-right font-semibold">{formatQty(r.fridge)}</td><td className="num px-5 text-right">{formatMoney(r.fridge * r.price, sc.currency)}</td></tr>)}
            {rows.length === 0 && <tr><td colSpan={4} className="px-5 py-10 text-center text-ink-3">Aucun article n&apos;est vendable au frigo. Cochez « Vendable au frigo » dans la fiche article.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
