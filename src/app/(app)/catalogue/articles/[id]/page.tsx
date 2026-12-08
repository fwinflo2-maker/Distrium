import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { formatMoney, formatQty } from "@/lib/money";
import { PRICE_FIELDS } from "@/lib/catalog";
import { Active, PageHeader, ReadOnlyNote } from "@/components/ui/list";
import ArticleForm from "../ArticleForm";
import { articleFormContext } from "../options";

export const metadata: Metadata = { title: "Article" };

export default async function ArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await pageCtx("catalog", "catalog.read");
  const a = await ctx.db.article.findFirst({ where: { id }, include: { prices: true, stocks: true } });
  if (!a) notFound();
  const [o, depots, history, users] = await Promise.all([
    articleFormContext(ctx),
    ctx.db.depot.findMany({ orderBy: { code: "asc" } }),
    ctx.db.priceHistory.findMany({ where: { articleId: id }, orderBy: { createdAt: "desc" }, take: 30 }),
    ctx.db.user.findMany({ select: { id: true, name: true } }),
  ]);
  const canEdit = ctx.has("catalog.write");
  const showPrices = ctx.has("prices.read");
  const types = await ctx.db.customerType.findMany();
  const label = (f: string) => f.startsWith("type:") ? `Prix ${types.find((t) => t.code === f.slice(5))?.name ?? f.slice(5)}` : PRICE_FIELDS[f as keyof typeof PRICE_FIELDS] ?? f;
  const visibleHistory = history.filter((h) => ctx.has("costs.read") || h.field !== "purchasePrice");
  const n = (v: unknown) => (v == null ? null : Number(v));

  return (
    <>
      <PageHeader title={a.name} parent={{ label: "Articles", href: "/catalogue" }} sub={<span className="inline-flex items-center gap-2"><span className="font-mono text-[0.86rem]">{a.code}</span><Active on={a.active} /></span>} />
      {!canEdit && <ReadOnlyNote />}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
        <ArticleForm {...o} readOnly={!canEdit} canPrices={o.canPrices && canEdit || (!canEdit && showPrices)} canCosts={o.canCosts}
          a={{
            id: a.id, code: a.code, barcode: a.barcode, name: a.name, brand: a.brand, format: a.format, categoryId: a.categoryId, supplierId: a.supplierId,
            packagingId: a.packagingId, unitsPerCase: a.unitsPerCase, alertThreshold: Number(a.alertThreshold), fridgeSellable: a.fridgeSellable, active: a.active,
            purchasePrice: o.canCosts ? Number(a.purchasePrice) : undefined, wholesalePrice: Number(a.wholesalePrice), retailPrice: n(a.retailPrice), minPrice: n(a.minPrice), regulatedPrice: n(a.regulatedPrice),
            typePrices: Object.fromEntries(a.prices.map((p) => [p.customerTypeId, Number(p.price)])),
          }} />
        <aside className="space-y-4">
          <div className="panel p-5">
            <h2 className="text-[0.95rem] font-semibold">Stock par dépôt</h2>
            <ul className="mt-3 divide-y divide-line text-[0.92rem]">
              {depots.map((d) => {
                const s = a.stocks.find((x) => x.depotId === d.id);
                return (
                  <li key={d.id} className="flex items-baseline justify-between gap-3 py-2">
                    <span className="text-ink-2">{d.name}</span>
                    <span className="num font-medium">{formatQty(s?.quantity ?? 0)}{s && Number(s.fridgeQty) > 0 && <span className="ml-1 font-normal text-ink-3">+ {formatQty(s.fridgeQty)} frigo</span>}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          {showPrices && (
            <div className="panel p-5">
              <h2 className="text-[0.95rem] font-semibold">Historique des prix</h2>
              {visibleHistory.length === 0 ? <p className="mt-2 text-[0.9rem] text-ink-3">Aucun changement de prix enregistré.</p> : (
                <ul className="mt-3 space-y-3 text-[0.88rem]">
                  {visibleHistory.map((h) => (
                    <li key={h.id}>
                      <div className="flex justify-between gap-2"><span className="font-medium">{label(h.field)}</span><span className="text-ink-3">{h.createdAt.toLocaleDateString("fr-FR")}</span></div>
                      <div className="num text-ink-2">{h.oldValue == null ? "—" : formatMoney(h.oldValue, o.currency)} → {h.newValue == null ? "—" : formatMoney(h.newValue, o.currency)}</div>
                      <div className="text-ink-3">{users.find((u) => u.id === h.userId)?.name ?? "—"}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
