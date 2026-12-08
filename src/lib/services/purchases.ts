// Achats et réceptions (§ 7.5) : brouillon, validation, annulation, règlements fournisseurs.
import "server-only";
import { computePurchase, weightedCost } from "@/lib/flows";
import { companyOf, movePackaging, moveStock, nextNumber, requireCash, reversePackaging, reverseStock, RuleError, sessionBalance, type Tx } from "./ledger";
import { NeedsConfirm } from "./sales";
import { workDate } from "./dashboard";
import { markRecalc } from "./rebates";

const n = (v: unknown) => (v == null ? 0 : Number(v));

export interface PurchaseInput {
  depotId: string; date: Date; supplierId: string; deliveryNoteRef?: string | null; invoiceRef?: string | null; note?: string | null;
  lines: { articleId: string; qtyOrdered: number; qtyReceived: number; unitPrice: number }[];
  packaging: { packagingId: string; returnedEmpty: number; receivedFull: number }[];
  loadingFees?: number | null;
}

export async function savePurchaseDraft(tx: Tx, tid: string, userId: string, id: string | null, d: PurchaseInput) {
  const [company, supplier, packs] = await Promise.all([
    companyOf(tx, tid), tx.supplier.findFirst({ where: { id: d.supplierId, tenantId: tid } }),
    tx.packaging.findMany({ where: { tenantId: tid, id: { in: d.packaging.map((p) => p.packagingId) } } }),
  ]);
  if (!supplier) throw new RuleError("Fournisseur introuvable.");
  if (!d.lines.length && !d.packaging.some((p) => p.returnedEmpty > 0 || p.receivedFull > 0)) throw new RuleError("Ajoutez au moins un article reçu ou des vides rendus.");
  const packaging = d.packaging.filter((p) => p.returnedEmpty > 0 || p.receivedFull > 0).map((p) => ({ ...p, depositUnit: company.depositMode === "CASH" ? n(packs.find((x) => x.id === p.packagingId)?.depositPrice) : 0 }));
  const c = computePurchase({ lines: d.lines, loadingFeePerCase: n(supplier.loadingFee), loadingFees: d.loadingFees, packaging, decimals: company.currencyDecimals });
  if (id) {
    const p = await tx.purchase.findFirst({ where: { id, tenantId: tid } });
    if (!p) throw new RuleError("Achat introuvable.");
    if (p.status !== "DRAFT") throw new RuleError("Cet achat est validé : annulez d'abord sa validation pour le modifier.");
    await tx.purchaseLine.deleteMany({ where: { purchaseId: id } });
    await tx.purchasePackaging.deleteMany({ where: { purchaseId: id } });
  }
  const data = {
    depotId: d.depotId, date: d.date, supplierId: d.supplierId, deliveryNoteRef: d.deliveryNoteRef ?? null, invoiceRef: d.invoiceRef ?? null, note: d.note ?? null,
    totalGoods: c.goods, loadingFees: c.loading, depositAmount: c.deposit, totalDue: c.total,
    lines: { create: d.lines.map((l) => ({ articleId: l.articleId, qtyOrdered: l.qtyOrdered, qtyReceived: l.qtyReceived, unitPrice: l.unitPrice, amount: Math.round(l.qtyReceived * l.unitPrice * 10 ** company.currencyDecimals) / 10 ** company.currencyDecimals })) },
    packaging: { create: packaging },
  };
  const p = id ? await tx.purchase.update({ where: { id }, data }) : await tx.purchase.create({ data: { ...data, tenantId: tid, createdById: userId } });
  return p.id;
}

/** Validation (RG-ACH-01 à 04) : entrée en stock, vides rendus, prix d'achat, échéance. */
export async function validatePurchase(tx: Tx, tid: string, id: string, userId: string, confirm: boolean) {
  const p = await tx.purchase.findFirst({ where: { id, tenantId: tid }, include: { lines: true, packaging: true, supplier: true } });
  if (!p) throw new RuleError("Achat introuvable.");
  if (p.status !== "DRAFT") throw new RuleError("Cet achat n'est pas un brouillon.");
  const company = await companyOf(tx, tid);
  const articles = await tx.article.findMany({ where: { tenantId: tid, id: { in: p.lines.map((l) => l.articleId) } } });
  const name = (aid: string) => articles.find((a) => a.id === aid)?.name ?? "Article";
  const internal = !!p.sourceSaleId;
  const warnings: string[] = [];
  for (const l of p.lines) if (n(l.qtyOrdered) > 0 && n(l.qtyOrdered) !== n(l.qtyReceived)) warnings.push(`${name(l.articleId)} : ${n(l.qtyReceived)} reçus pour ${n(l.qtyOrdered)} commandés.`);
  const cases = p.lines.reduce((s, l) => s + n(l.qtyReceived), 0);
  if (!internal && n(p.supplier.minOrderQty) > 0 && cases > 0 && cases < n(p.supplier.minOrderQty)) warnings.push(`${cases} casiers : sous le minimum de commande de ${p.supplier.name} (${n(p.supplier.minOrderQty)}).`);
  if (warnings.length && !confirm) throw new NeedsConfirm(warnings);

  const number = p.number ?? (await nextNumber(tx, tid, "ACH", p.depotId, p.date));
  const priceChanges: { articleId: string; before: number; after: number }[] = [];
  for (const l of p.lines) {
    if (n(l.qtyReceived) <= 0) continue;
    const a = articles.find((x) => x.id === l.articleId)!;
    if (!internal) {
      const stock = await tx.stock.aggregate({ where: { tenantId: tid, articleId: a.id }, _sum: { quantity: true } });
      const cost = company.cfg.purchases.valuation === "wac" ? weightedCost(n(stock._sum.quantity), n(a.purchasePrice), n(l.qtyReceived), n(l.unitPrice), company.currencyDecimals) : n(l.unitPrice);
      if (cost !== n(a.purchasePrice)) {
        priceChanges.push({ articleId: a.id, before: n(a.purchasePrice), after: cost });
        await tx.article.update({ where: { id: a.id }, data: { purchasePrice: cost } });
        await tx.priceHistory.create({ data: { tenantId: tid, articleId: a.id, field: "purchasePrice", oldValue: a.purchasePrice, newValue: cost, userId } });
      }
    }
    await moveStock(tx, { tid, depotId: p.depotId, articleId: a.id, qty: n(l.qtyReceived), type: internal ? "transfer" : "purchase", sourceType: "Purchase", sourceId: p.id, userId, name: a.name });
  }
  for (const k of p.packaging) {
    if (n(k.returnedEmpty) > 0) await movePackaging(tx, { tid, depotId: p.depotId, packagingId: k.packagingId, supplierId: p.supplierId, type: "supplier_return", emptiesDelta: -n(k.returnedEmpty), owedDelta: -n(k.returnedEmpty), sourceType: "Purchase", sourceId: p.id, userId });
    if (n(k.receivedFull) > 0) await movePackaging(tx, { tid, depotId: p.depotId, packagingId: k.packagingId, supplierId: p.supplierId, type: "supplier_receipt", owedDelta: n(k.receivedFull), sourceType: "Purchase", sourceId: p.id, userId });
  }
  const due = new Date(p.date.getTime() + p.supplier.paymentDays * 86400_000);
  await tx.purchase.update({ where: { id: p.id }, data: { number, status: "VALIDATED", validatedById: userId, validatedAt: new Date(), dueDate: due, ...(internal && { paid: p.totalDue }) } });
  return { number, priceChanges };
}

/** RG-ACH-02 : retrait des entrées en stock et des mouvements d'emballages ; impossible si le stock a déjà été vendu. */
export async function unvalidatePurchase(tx: Tx, tid: string, id: string) {
  const p = await tx.purchase.findFirst({ where: { id, tenantId: tid } });
  if (!p || p.status !== "VALIDATED") throw new RuleError("Seul un achat validé peut être annulé.");
  if (await tx.supplierPayment.count({ where: { tenantId: tid, purchaseId: id, status: "VALIDATED" } })) throw new RuleError("Des règlements fournisseur sont rattachés à cet achat : annulez-les d'abord.");
  await reverseStock(tx, tid, "Purchase", id, "Annulation impossible");
  await reversePackaging(tx, tid, "Purchase", id);
  if (!p.sourceSaleId) await markRecalc(tx, tid, "received", p.supplierId, p.date);
  return p;
}

/** Règlement fournisseur (RG-ACH-05) ; en espèces, il sort de la caisse ouverte. */
export async function paySupplier(tx: Tx, tid: string, userId: string, purchaseId: string, amount: number, mode: string, reference: string | null) {
  const p = await tx.purchase.findFirst({ where: { id: purchaseId, tenantId: tid }, include: { supplier: true } });
  if (!p || p.status !== "VALIDATED") throw new RuleError("Seul un achat validé peut être réglé.");
  const rest = n(p.totalDue) - n(p.paid);
  if (amount <= 0) throw new RuleError("Saisissez un montant supérieur à zéro.");
  if (amount > rest + 0.005) throw new RuleError(`Le montant dépasse le reste à payer (${rest}).`);
  let sessionId: string | null = null;
  if (mode === "cash") {
    const s = await requireCash(tx, tid, p.depotId, userId);
    const bal = await sessionBalance(tx, tid, s.id);
    if (bal.expected < amount) throw new RuleError(`Espèces insuffisantes en caisse : solde théorique ${bal.expected}.`);
    sessionId = s.id;
  }
  const date = workDate();
  const sp = await tx.supplierPayment.create({ data: { tenantId: tid, depotId: p.depotId, purchaseId: p.id, date, amount, mode, reference, cashSessionId: sessionId, createdById: userId } });
  if (mode === "cash") await tx.cashEntry.create({ data: { tenantId: tid, depotId: p.depotId, cashSessionId: sessionId, date, kind: "out", category: "Règlement fournisseur", amount, mode, label: `Règlement ${p.supplier.name} · ${p.number}`, number: await nextNumber(tx, tid, "DEP", p.depotId, date), sourceType: "SupplierPayment", sourceId: sp.id, createdById: userId } });
  await tx.purchase.update({ where: { id: p.id }, data: { paid: { increment: amount } } });
  return sp;
}

export async function cancelSupplierPayment(tx: Tx, tid: string, userId: string, id: string, reason: string) {
  const sp = await tx.supplierPayment.findFirst({ where: { id, tenantId: tid, status: "VALIDATED" } });
  if (!sp) throw new RuleError("Règlement introuvable ou déjà annulé.");
  if (sp.cashSessionId) {
    const s = await tx.cashSession.findUnique({ where: { id: sp.cashSessionId } });
    if (s?.closedAt) throw new RuleError("La caisse de ce règlement est clôturée : enregistrez plutôt une entrée de caisse.");
  }
  await tx.cashEntry.updateMany({ where: { tenantId: tid, sourceType: "SupplierPayment", sourceId: id }, data: { status: "cancelled", cancelReason: reason } });
  await tx.supplierPayment.update({ where: { id }, data: { status: "CANCELLED", cancelledById: userId, cancelledAt: new Date(), cancelReason: reason } });
  await tx.purchase.update({ where: { id: sp.purchaseId }, data: { paid: { decrement: sp.amount } } });
}
