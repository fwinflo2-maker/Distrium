// Ventes : validation, annulation de validation, annulation définitive (§ 7.1, 7.4).
import { markRecalc } from "./rebates";
import "server-only";
import type { Prisma } from "@prisma/client";
import { checkSale, computeSale, paymentStatus, type SaleCalc } from "@/lib/flows";
import { formatMoney } from "@/lib/money";
import { companyOf, movePackaging, moveStock, nextNumber, recordPayment, reverseStock, reversePackaging, RuleError, type Tx } from "./ledger";
import { workDate } from "./dashboard";

const n = (v: unknown) => (v == null ? 0 : Number(v));

export class NeedsConfirm extends Error {
  constructor(public warnings: string[]) { super("confirm"); }
}

export interface SaleDraftInput {
  depotId: string; date: Date; customerId: string; kind: "NORMAL" | "FRIDGE" | "TRANSFER_OUT"; delivery: boolean; isOrder: boolean; targetDepotId?: string | null; note?: string | null;
  lines: { articleId: string; quantity: number; unitPrice: number; discountPct: number }[];
  packaging: { packagingId: string; out?: number; returned?: number }[];
  rebate: number;
}

/** Taux de TVA et taxes en vigueur à une date (RG-VTE-03). */
export async function fiscalAt(tx: Tx, tid: string, date: Date) {
  const [vat, taxes] = await Promise.all([
    tx.vatRate.findFirst({ where: { tenantId: tid, validFrom: { lte: date } }, orderBy: { validFrom: "desc" } }),
    tx.tax.findMany({ where: { tenantId: tid, active: true, validFrom: { lte: date }, OR: [{ validTo: null }, { validTo: { gte: date } }] } }),
  ]);
  const byCat = new Map<string, { kind: "PER_UNIT" | "PERCENT"; value: number }[]>();
  for (const t of taxes) {
    const k = t.categoryId ?? "*";
    byCat.set(k, [...(byCat.get(k) ?? []), { kind: t.kind, value: n(t.value) }]);
  }
  return { vatRate: n(vat?.rate), taxesFor: (catId: string) => [...(byCat.get(catId) ?? []), ...(byCat.get("*") ?? [])] };
}

/** Calcule une vente à partir des données en base (prix saisis, articles, client). */
export async function calcSale(tx: Tx, tid: string, d: SaleDraftInput): Promise<{ calc: SaleCalc; company: Awaited<ReturnType<typeof companyOf>>; customer: Prisma.CustomerGetPayload<{ include: { packagingBalances: true } }>; type: { isWholesale: boolean } | null; articles: Map<string, Prisma.ArticleGetPayload<{ include: { packaging: true } }>> }> {
  const [company, customer, arts, fiscal] = await Promise.all([
    companyOf(tx, tid),
    tx.customer.findFirst({ where: { id: d.customerId, tenantId: tid }, include: { packagingBalances: true } }),
    tx.article.findMany({ where: { tenantId: tid, id: { in: d.lines.map((l) => l.articleId) } }, include: { packaging: true } }),
    fiscalAt(tx, tid, d.date),
  ]);
  if (!customer) throw new RuleError("Client introuvable.");
  const type = await tx.customerType.findUnique({ where: { id: customer.customerTypeId } });
  const articles = new Map(arts.map((a) => [a.id, a]));
  const transfer = d.kind === "TRANSFER_OUT";
  const calc = computeSale({
    lines: d.lines.map((l) => {
      const a = articles.get(l.articleId);
      if (!a) throw new RuleError("Un article de la vente n'existe plus.");
      return { articleId: a.id, quantity: l.quantity, unitPrice: l.unitPrice, discountPct: l.discountPct, taxes: fiscal.taxesFor(a.categoryId), packaging: a.packaging?.returnable ? { id: a.packaging.id, depositPrice: n(a.packaging.depositPrice) } : null };
    }),
    packaging: d.packaging,
    vatRate: fiscal.vatRate, pricesIncludeVat: company.pricesIncludeVat, vatExempt: !!type?.isWholesale && !company.vatOnWholesale,
    decimals: company.currencyDecimals, depositMode: company.depositMode, depositInInvoice: company.depositInInvoice, depositExempt: customer.depositExempt,
    noDeposit: transfer, rebateAvailable: n(customer.creditBalance), rebateRequested: d.rebate,
  });
  return { calc, company, customer, type, articles };
}

/** Enregistre (ou remplace) le brouillon ; renvoie son id. RG-DOC-01 : aucun effet sur le stock ni l'argent. */
export async function saveDraft(tx: Tx, tid: string, userId: string, id: string | null, d: SaleDraftInput) {
  const { calc } = await calcSale(tx, tid, d);
  if (id) {
    const s = await tx.sale.findFirst({ where: { id, tenantId: tid } });
    if (!s) throw new RuleError("Vente introuvable.");
    if (s.status !== "DRAFT") throw new RuleError("Cette vente est validée : annulez d'abord sa validation pour la modifier.");
    await tx.saleLine.deleteMany({ where: { saleId: id } });
    await tx.salePackaging.deleteMany({ where: { saleId: id } });
  }
  const data = {
    depotId: d.depotId, date: d.date, customerId: d.customerId, kind: d.kind, delivery: d.delivery, isOrder: d.isOrder, targetDepotId: d.targetDepotId ?? null, note: d.note ?? null,
    orderStatus: d.isOrder ? ("TO_PREPARE" as const) : ("NONE" as const),
    totalHT: calc.ht, totalVAT: calc.vat, totalTaxes: calc.tax, totalTTC: calc.ttc, depositAmount: calc.deposit, rebateDeducted: calc.rebate, totalDue: calc.net,
  };
  const lines = d.lines.filter((l) => l.quantity > 0).map((l, i) => ({ articleId: l.articleId, quantity: l.quantity, unitPrice: l.unitPrice, discountPct: l.discountPct, amountHT: calc.lines[i].ht, amountVAT: calc.lines[i].vat, amountTax: calc.lines[i].tax, amountTTC: calc.lines[i].ttc }));
  const packaging = calc.packaging.map((p) => ({ packagingId: p.packagingId, out: p.out, returned: p.returned, depositUnit: p.depositUnit, amount: p.amount }));
  const sale = id
    ? await tx.sale.update({ where: { id }, data: { ...data, lines: { create: lines }, packaging: { create: packaging } } })
    : await tx.sale.create({ data: { ...data, tenantId: tid, createdById: userId, lines: { create: lines }, packaging: { create: packaging } } });
  return sale.id;
}

export interface ValidateOpts { userId: string; isManager: boolean; forceCredit: boolean; confirm: boolean; payment?: { mode: string; amount: number; reference?: string | null } | null }

/** Validation (RG-DOC-02) : contrôles RG-VTE-10 à 16 puis effets § 7.4.4, en une transaction. */
export async function validateSale(tx: Tx, tid: string, saleId: string, o: ValidateOpts) {
  const sale = await tx.sale.findFirst({ where: { id: saleId, tenantId: tid }, include: { lines: true, packaging: true } });
  if (!sale) throw new RuleError("Vente introuvable.");
  if (sale.status !== "DRAFT") throw new RuleError("Cette vente n'est pas un brouillon.");
  const d: SaleDraftInput = {
    depotId: sale.depotId, date: sale.date, customerId: sale.customerId, kind: sale.kind, delivery: sale.delivery, isOrder: sale.isOrder, targetDepotId: sale.targetDepotId,
    lines: sale.lines.map((l) => ({ articleId: l.articleId, quantity: n(l.quantity), unitPrice: n(l.unitPrice), discountPct: n(l.discountPct) })),
    packaging: sale.packaging.map((p) => ({ packagingId: p.packagingId, out: n(p.out), returned: n(p.returned) })), rebate: n(sale.rebateDeducted),
  };
  const { calc, company, customer, articles } = await calcSale(tx, tid, d);
  if (company.cfg.stock.blockSalesDuringInventory && (await tx.inventory.count({ where: { tenantId: tid, depotId: sale.depotId, status: "DRAFT", target: "articles" } })))
    throw new RuleError("Un inventaire est en cours dans ce dépôt : les ventes sont bloquées jusqu'à sa validation.");
  const transfer = sale.kind === "TRANSFER_OUT";
  const fridge = sale.kind === "FRIDGE";
  const stocks = await tx.stock.findMany({ where: { tenantId: tid, depotId: sale.depotId, articleId: { in: d.lines.map((l) => l.articleId) } } });
  const need = new Map<string, number>();
  for (const l of d.lines) need.set(l.articleId, (need.get(l.articleId) ?? 0) + l.quantity);
  const out = await tx.$queryRaw<{ c: unknown }[]>`SELECT COALESCE(SUM(totalDue - paid),0) c FROM Sale WHERE tenantId = ${tid} AND customerId = ${customer.id} AND status = 'VALIDATED' AND paymentStatus <> 'PAID'`;
  const outstanding = n(out[0]?.c);
  const pay = o.payment && o.payment.amount > 0 ? { ...o.payment, amount: Math.min(o.payment.amount, calc.net) } : null;
  if (o.payment && o.payment.amount > calc.net + 0.005 && o.payment.mode !== "cash")
    throw new RuleError("Le montant payé dépasse le net à payer : seul un paiement en espèces peut donner lieu à un rendu de monnaie.");
  const cashOpen = pay?.mode === "cash" ? !!(await tx.cashSession.findFirst({ where: { tenantId: tid, depotId: sale.depotId, closedAt: null } })) : true;
  const packs = await tx.packaging.findMany({ where: { tenantId: tid, id: { in: calc.packaging.map((p) => p.packagingId) } } });
  const fmt = (x: number) => formatMoney(x, company.currency);

  const r = checkSale({
    lines: [...need.entries()].map(([id, qty]) => {
      const a = articles.get(id)!;
      const st = stocks.find((s) => s.articleId === id);
      const line = d.lines.find((l) => l.articleId === id)!;
      return { name: a.name, quantity: qty, unitPrice: transfer ? n(a.purchasePrice) : line.unitPrice * (1 - line.discountPct / 100), available: n(fridge ? st?.fridgeQty : st?.quantity), minPrice: transfer ? null : a.minPrice == null ? null : n(a.minPrice), regulatedPrice: transfer || a.regulatedPrice == null ? null : n(a.regulatedPrice) };
    }),
    priceMode: company.priceMode, isManager: o.isManager,
    customer: { status: customer.status, isWalkIn: customer.isWalkIn && !transfer, creditLimit: n(customer.creditLimit), outstanding },
    remaining: transfer ? 0 : calc.net - (pay?.amount ?? 0), creditControl: company.cfg.sales.creditControl, forceCredit: o.forceCredit,
    cashPayment: pay?.mode === "cash", cashOpen,
    packaging: calc.packaging.map((p) => ({ name: packs.find((x) => x.id === p.packagingId)?.name ?? "Emballage", returned: p.returned, out: p.out, balance: n(customer.packagingBalances.find((b) => b.packagingId === p.packagingId)?.quantity) })),
    fmt,
  });
  if (transfer && (!sale.targetDepotId || sale.targetDepotId === sale.depotId)) r.errors.push("Choisissez le dépôt de destination de la cession (différent du dépôt de départ).");
  if (r.errors.length) throw new RuleError(r.errors.join(" "));
  if (r.warnings.length && !o.confirm) throw new NeedsConfirm(r.warnings);

  const number = sale.number ?? (await nextNumber(tx, tid, transfer ? "CES" : "VTE", sale.depotId, sale.date));
  // 1. sorties de stock
  for (const l of d.lines) {
    const a = articles.get(l.articleId)!;
    await moveStock(tx, { tid, depotId: sale.depotId, articleId: l.articleId, qty: -l.quantity, location: fridge ? "fridge" : "main", type: transfer ? "transfer" : fridge ? "fridge_sale" : "sale", sourceType: "Sale", sourceId: sale.id, userId: o.userId, name: a.name });
  }
  // 2. emballages : sortie consignée et vides repris
  if (!transfer) for (const p of calc.packaging) {
    if (p.out) await movePackaging(tx, { tid, depotId: sale.depotId, packagingId: p.packagingId, customerId: customer.id, type: "out_deposit", customerDelta: p.out, sourceType: "Sale", sourceId: sale.id, userId: o.userId });
    if (p.returned) await movePackaging(tx, { tid, depotId: sale.depotId, packagingId: p.packagingId, customerId: customer.id, type: "return", customerDelta: -p.returned, emptiesDelta: p.returned, sourceType: "Sale", sourceId: sale.id, userId: o.userId });
  }
  // avoir déduit
  if (calc.rebate > 0) await tx.customer.update({ where: { id: customer.id }, data: { creditBalance: { decrement: calc.rebate } } });
  // coût d'achat figé pour la marge
  for (const l of await tx.saleLine.findMany({ where: { saleId: sale.id } }))
    await tx.saleLine.update({ where: { id: l.id }, data: { unitCost: n(articles.get(l.articleId)?.purchasePrice) } });

  await tx.sale.update({
    where: { id: sale.id },
    data: {
      number, status: "VALIDATED", validatedById: o.userId, validatedAt: new Date(), creditForcedBy: r.creditForced ? o.userId : null,
      totalHT: calc.ht, totalVAT: calc.vat, totalTaxes: calc.tax, totalTTC: calc.ttc, depositAmount: calc.deposit, rebateDeducted: calc.rebate, totalDue: calc.net,
      paid: 0, paymentStatus: paymentStatus(calc.net, 0), orderStatus: sale.isOrder ? "DELIVERED" : sale.orderStatus,
    },
  });
  // 3-4. paiement immédiat et statut
  if (pay && !transfer) await recordPayment(tx, { tid, depotId: sale.depotId, customerId: customer.id, amount: pay.amount, mode: pay.mode, reference: pay.reference, date: workDate(), userId: o.userId, saleIds: [sale.id], decimals: company.currencyDecimals, allowSurplus: false });
  // cession : entrée en brouillon au dépôt de destination (§ 7.4.7)
  if (transfer) {
    const sup = await internalSupplier(tx, tid);
    await tx.purchase.create({
      data: {
        tenantId: tid, depotId: sale.targetDepotId!, date: sale.date, supplierId: sup.id, sourceSaleId: sale.id, note: `Cession ${number}`, createdById: o.userId,
        totalGoods: calc.ttc, totalDue: calc.ttc,
        lines: { create: d.lines.map((l) => ({ articleId: l.articleId, qtyOrdered: l.quantity, qtyReceived: l.quantity, unitPrice: l.unitPrice, amount: Math.round(l.quantity * l.unitPrice) })) },
      },
    });
  }
  return { number, creditForced: r.creditForced, warnings: r.warnings };
}

export async function internalSupplier(tx: Tx, tid: string) {
  return (await tx.supplier.findFirst({ where: { tenantId: tid, code: "INTERNE" } }))
    ?? tx.supplier.create({ data: { tenantId: tid, code: "INTERNE", name: "Cession interne (autre dépôt)" } });
}

/** Retire exactement les effets de la validation (RG-DOC-03) ; impossible tant que des paiements sont rattachés (RG-DOC-05). */
export async function unvalidateSale(tx: Tx, tid: string, saleId: string, label: string) {
  const sale = await tx.sale.findFirst({ where: { id: saleId, tenantId: tid } });
  if (!sale || sale.status !== "VALIDATED") throw new RuleError("Seule une vente validée peut être annulée.");
  const allocs = await tx.paymentAllocation.count({ where: { saleId, payment: { status: "VALIDATED" } } });
  if (allocs) throw new RuleError(`Des paiements sont rattachés à cette vente : annulez-les d'abord (Encaissements), puis ${label}.`);
  if (sale.kind === "TRANSFER_OUT") {
    const p = await tx.purchase.findFirst({ where: { tenantId: tid, sourceSaleId: sale.id, status: { not: "CANCELLED" } } });
    if (p?.status === "VALIDATED") throw new RuleError("La cession a déjà été réceptionnée au dépôt de destination : annulez d'abord cette réception.");
    if (p) await tx.purchase.delete({ where: { id: p.id } });
  }
  await reverseStock(tx, tid, "Sale", sale.id, "Annulation impossible");
  await reversePackaging(tx, tid, "Sale", sale.id);
  if (n(sale.rebateDeducted) > 0) await tx.customer.update({ where: { id: sale.customerId }, data: { creditBalance: { increment: sale.rebateDeducted } } });
  await markRecalc(tx, tid, "granted", sale.customerId, sale.date);
  return sale;
}
