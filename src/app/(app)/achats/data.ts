import "server-only";
import type { Ctx } from "@/lib/auth";
import { scope } from "@/lib/services/scope";
import type { PurchaseForm } from "./PurchaseEditor";

const n = (v: unknown) => (v == null ? 0 : Number(v));

/** Fournisseurs, articles et soldes d'emballages du dépôt pour l'écran de réception. */
export async function purchaseFormContext(ctx: Ctx, depotId: string): Promise<PurchaseForm> {
  const sc = await scope(ctx);
  const [suppliers, articles, packagings, stocks] = await Promise.all([
    ctx.db.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    ctx.db.article.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, code: true, supplierId: true, purchasePrice: true, packagingId: true } }),
    ctx.db.packaging.findMany({ where: { active: true, returnable: true }, orderBy: { name: "asc" } }),
    ctx.db.packagingStock.findMany({ where: { depotId } }),
  ]);
  const settings = (sc.company?.settings ?? {}) as { purchases?: { storekeeperValidates?: boolean } };
  return {
    depotId, today: sc.today.toISOString().slice(0, 10), currency: sc.currency, decimals: sc.decimals,
    canValidate: ctx.has("purchases.validate") || (ctx.s.role === "STOREKEEPER" && !!settings.purchases?.storekeeperValidates),
    deposit: sc.company?.depositMode === "CASH",
    suppliers: suppliers.map((s) => ({ id: s.id, name: s.name, loadingFee: n(s.loadingFee), minOrderQty: n(s.minOrderQty), paymentDays: s.paymentDays })),
    articles: articles.map((a) => ({ id: a.id, name: a.name, code: a.code, supplierId: a.supplierId, price: n(a.purchasePrice), packagingId: a.packagingId })),
    packagings: packagings.map((p) => { const s = stocks.find((x) => x.packagingId === p.id); return { id: p.id, name: p.name, depositPrice: n(p.depositPrice), empties: n(s?.empties), owed: n(s?.owedToSupplier) }; }),
  };
}
