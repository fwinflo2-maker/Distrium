import "server-only";
import type { Ctx } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fiscalAt } from "@/lib/services/sales";
import { scope } from "@/lib/services/scope";
import { PAYMENT_MODES } from "@/lib/flows";

const n = (v: unknown) => (v == null ? 0 : Number(v));

export type SaleForm = Awaited<ReturnType<typeof saleFormContext>>;

/** Tout ce dont l'écran « Nouvelle vente » a besoin pour calculer en direct (le serveur recalcule à l'enregistrement). */
export async function saleFormContext(ctx: Ctx, depotId: string) {
  const sc = await scope(ctx);
  const company = sc.company!;
  const fiscal = await prisma.$transaction((tx) => fiscalAt(tx, ctx.s.tid, sc.today));
  const [articles, customers, types, cash, balances, open] = await Promise.all([
    ctx.db.article.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { packaging: true, prices: true, stocks: { where: { depotId } } } }),
    ctx.db.customer.findMany({ orderBy: [{ isWalkIn: "desc" }, { name: "asc" }], select: { id: true, code: true, name: true, phone: true, customerTypeId: true, status: true, isWalkIn: true, creditLimit: true, creditBalance: true, depositExempt: true, salesRepId: true } }),
    ctx.db.customerType.findMany(),
    ctx.db.cashSession.findFirst({ where: { depotId, closedAt: null } }),
    ctx.db.customerPackagingBalance.findMany({ where: { quantity: { not: 0 } }, select: { customerId: true, packagingId: true, quantity: true } }),
    ctx.db.sale.groupBy({ by: ["customerId"], where: { status: "VALIDATED", paymentStatus: { not: "PAID" } }, _sum: { totalDue: true, paid: true } }),
  ]);
  const outstanding = new Map(open.map((o) => [o.customerId, n(o._sum.totalDue) - n(o._sum.paid)]));
  const own = ctx.has("customers.own");
  const role = ctx.s.role;
  const restricted = role === "CASHIER" || role === "SALES";
  return {
    depotId, depots: sc.depots, today: sc.today.toISOString().slice(0, 10),
    currency: sc.currency, decimals: sc.decimals,
    company: { pricesIncludeVat: company.pricesIncludeVat, vatOnWholesale: company.vatOnWholesale, depositMode: company.depositMode, depositInInvoice: company.depositInInvoice, priceMode: company.priceMode },
    vatRate: fiscal.vatRate,
    fridgeEnabled: sc.cfg.stock.fridgeEnabled,
    cashOpen: !!cash,
    paymentModes: (sc.cfg.cash.paymentModes as string[]).map((m) => ({ value: m, label: PAYMENT_MODES[m] ?? m })),
    rights: {
      validate: ctx.has("sales.validate"), manager: ctx.has("docs.supervise"), discount: ctx.has("sales.discount"),
      price: !ctx.has("sales.price") ? "no" : restricted ? sc.cfg.sales.cashierPriceEdit : "yes",
      maxDiscount: restricted ? sc.cfg.sales.cashierMaxDiscountPct : 100, costs: ctx.has("costs.read"),
    },
    types: types.map((t) => ({ id: t.id, name: t.name, isWholesale: t.isWholesale, usesWholesalePrice: t.usesWholesalePrice })),
    articles: articles.map((a) => ({
      id: a.id, code: a.code, barcode: a.barcode, name: a.name, format: a.format, unitsPerCase: a.unitsPerCase,
      wholesale: n(a.wholesalePrice), retail: a.retailPrice == null ? null : n(a.retailPrice), purchase: n(a.purchasePrice),
      minPrice: a.minPrice == null ? null : n(a.minPrice), regulated: a.regulatedPrice == null ? null : n(a.regulatedPrice),
      typePrices: Object.fromEntries(a.prices.map((p) => [p.customerTypeId, n(p.price)])),
      taxes: fiscal.taxesFor(a.categoryId), fridge: a.fridgeSellable,
      packaging: a.packaging?.returnable ? { id: a.packaging.id, name: a.packaging.name, depositPrice: n(a.packaging.depositPrice) } : null,
      stock: n(a.stocks[0]?.quantity), fridgeStock: n(a.stocks[0]?.fridgeQty),
    })),
    customers: customers.filter((c) => !own || c.isWalkIn || c.salesRepId === ctx.s.uid).map((c) => ({
      id: c.id, code: c.code, name: c.name, phone: c.phone, typeId: c.customerTypeId, status: c.status, isWalkIn: c.isWalkIn,
      creditLimit: n(c.creditLimit), credit: n(c.creditBalance), depositExempt: c.depositExempt, outstanding: outstanding.get(c.id) ?? 0,
      balances: Object.fromEntries(balances.filter((b) => b.customerId === c.id).map((b) => [b.packagingId, n(b.quantity)])),
    })),
  };
}
