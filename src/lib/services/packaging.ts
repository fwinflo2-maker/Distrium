// Emballages (§ 7.4) : retours de vides clients, casse.
import "server-only";
import { returnRefund } from "@/lib/flows";
import { companyOf, movePackaging, nextNumber, recordPayment, requireCash, reversePackaging, reversePayment, RuleError, sessionBalance, type Tx } from "./ledger";
import { workDate } from "./dashboard";

const n = (v: unknown) => (v == null ? 0 : Number(v));
const fmt = (v: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(v);

export interface ReturnInput { depotId: string; customerId: string; refundMode: "cash" | "debt" | "credit"; lines: { packagingId: string; goodQty: number; brokenQty: number }[] }

/**
 * Retour de vides (RG-EMB-01 à 03) : le solde client baisse, les vides en bon état entrent au dépôt,
 * la casse est tracée ; la caution est remboursée en espèces, en déduction de dette ou en avoir.
 */
export async function saveReturn(tx: Tx, tid: string, userId: string, d: ReturnInput) {
  const lines = d.lines.filter((l) => l.goodQty > 0 || l.brokenQty > 0);
  if (!lines.length) throw new RuleError("Saisissez au moins une quantité rendue.");
  const [company, customer, packs, balances] = await Promise.all([
    companyOf(tx, tid), tx.customer.findFirst({ where: { id: d.customerId, tenantId: tid } }),
    tx.packaging.findMany({ where: { tenantId: tid, id: { in: lines.map((l) => l.packagingId) } } }),
    tx.customerPackagingBalance.findMany({ where: { tenantId: tid, customerId: d.customerId } }),
  ]);
  if (!customer) throw new RuleError("Client introuvable.");
  for (const l of lines) {
    const owed = n(balances.find((b) => b.packagingId === l.packagingId)?.quantity);
    const p = packs.find((x) => x.id === l.packagingId);
    if (l.goodQty + l.brokenQty > owed + 1e-9) { const k = Math.max(owed, 0); const unit = p?.type === "CRATE" ? "casier" : p?.type === "KEG" ? "fût" : p?.type === "BOTTLE" ? "bouteille" : "emballage"; throw new RuleError(`Ce client ne doit que ${fmt(k)} ${unit}${k > 1 ? "s" : ""}${p ? ` (${p.name})` : ""}.`); }
  }
  const date = workDate();
  const refund = company.depositMode === "CASH" && !customer.depositExempt
    ? returnRefund(lines.map((l) => ({ ...l, depositPrice: n(packs.find((p) => p.id === l.packagingId)?.depositPrice) })), company.cfg.packaging.brokenRetentionPct, company.currencyDecimals) : 0;
  if (refund > 0 && d.refundMode === "cash") {
    const s = await requireCash(tx, tid, d.depotId, userId);
    const bal = await sessionBalance(tx, tid, s.id);
    if (bal.expected < refund) throw new RuleError(`Espèces insuffisantes en caisse pour rembourser ${refund} : solde théorique ${bal.expected}.`);
  }
  const number = await nextNumber(tx, tid, "RET", d.depotId, date);
  const ret = await tx.packagingReturn.create({ data: {
    tenantId: tid, depotId: d.depotId, number, date, customerId: d.customerId, refundMode: refund > 0 ? d.refundMode : "none", refundAmount: refund,
    status: "VALIDATED", createdById: userId, validatedById: userId, validatedAt: new Date(), lines: { create: lines },
  } });
  for (const l of lines) {
    if (l.goodQty > 0) await movePackaging(tx, { tid, depotId: d.depotId, packagingId: l.packagingId, customerId: d.customerId, type: "return", customerDelta: -l.goodQty, emptiesDelta: l.goodQty, sourceType: "PackagingReturn", sourceId: ret.id, userId });
    if (l.brokenQty > 0) {
      await movePackaging(tx, { tid, depotId: d.depotId, packagingId: l.packagingId, customerId: d.customerId, type: "return_broken", customerDelta: -l.brokenQty, sourceType: "PackagingReturn", sourceId: ret.id, userId });
      const price = n(packs.find((p) => p.id === l.packagingId)?.depositPrice);
      await tx.packagingBreakage.create({ data: { tenantId: tid, depotId: d.depotId, date, packagingId: l.packagingId, quantity: l.brokenQty, cause: "customer", customerId: d.customerId, billed: company.depositMode === "CASH", amount: Math.round(l.brokenQty * price * company.cfg.packaging.brokenRetentionPct) / 100, sourceType: "PackagingReturn", sourceId: ret.id, createdById: userId } });
    }
  }
  if (refund > 0) {
    if (d.refundMode === "cash") {
      const s = await requireCash(tx, tid, d.depotId, userId);
      await tx.cashEntry.create({ data: { tenantId: tid, depotId: d.depotId, cashSessionId: s.id, date, kind: "out", category: "Remboursement de caution", amount: refund, mode: "cash", status: "validated", label: `Caution rendue à ${customer.name} · ${number}`, number: await nextNumber(tx, tid, "DEP", d.depotId, date), sourceType: "PackagingReturn", sourceId: ret.id, createdById: userId, validatedById: userId, validatedAt: new Date() } });
    } else if (d.refundMode === "debt") {
      await recordPayment(tx, { tid, depotId: d.depotId, customerId: d.customerId, amount: refund, mode: "deposit", reference: number, date, userId, decimals: company.currencyDecimals });
    } else {
      await tx.customer.update({ where: { id: d.customerId }, data: { creditBalance: { increment: refund } } });
    }
  }
  return { id: ret.id, number, refund };
}

export async function cancelReturn(tx: Tx, tid: string, userId: string, id: string, reason: string) {
  const r = await tx.packagingReturn.findFirst({ where: { id, tenantId: tid } });
  if (!r || r.status !== "VALIDATED") throw new RuleError("Retour introuvable ou déjà annulé.");
  const refund = n(r.refundAmount);
  if (refund > 0) {
    if (r.refundMode === "cash") {
      const e = await tx.cashEntry.findFirst({ where: { tenantId: tid, sourceType: "PackagingReturn", sourceId: id, status: { not: "cancelled" } } });
      if (e?.cashSessionId && (await tx.cashSession.findUnique({ where: { id: e.cashSessionId } }))?.closedAt) throw new RuleError("La caisse du remboursement est clôturée : annulation impossible.");
      await tx.cashEntry.updateMany({ where: { tenantId: tid, sourceType: "PackagingReturn", sourceId: id }, data: { status: "cancelled", cancelReason: reason } });
    } else if (r.refundMode === "debt") {
      const p = await tx.payment.findFirst({ where: { tenantId: tid, mode: "deposit", reference: r.number, status: "VALIDATED" } });
      if (p) await reversePayment(tx, tid, p.id, userId, reason);
    } else {
      const c = await tx.customer.update({ where: { id: r.customerId }, data: { creditBalance: { decrement: refund } } });
      if (n(c.creditBalance) < -0.005) throw new RuleError("L'avoir créé par ce retour a déjà été utilisé : annulation impossible.");
    }
  }
  await reversePackaging(tx, tid, "PackagingReturn", id);
  await tx.packagingBreakage.deleteMany({ where: { tenantId: tid, sourceType: "PackagingReturn", sourceId: id } });
  await tx.packagingReturn.update({ where: { id }, data: { status: "CANCELLED", cancelledById: userId, cancelledAt: new Date(), cancelReason: reason } });
  return r;
}

/** Casse constatée au dépôt (manutention, transport) : les vides sortent du stock d'emballages. */
export async function recordBreakage(tx: Tx, tid: string, userId: string, d: { depotId: string; packagingId: string; quantity: number; cause: string; date: Date }) {
  if (!(d.quantity > 0)) throw new RuleError("Saisissez une quantité supérieure à zéro.");
  const b = await tx.packagingBreakage.create({ data: { tenantId: tid, depotId: d.depotId, date: d.date, packagingId: d.packagingId, quantity: d.quantity, cause: d.cause, createdById: userId } });
  await movePackaging(tx, { tid, depotId: d.depotId, packagingId: d.packagingId, type: "breakage", emptiesDelta: -d.quantity, sourceType: "PackagingBreakage", sourceId: b.id, userId });
  return b;
}

export async function deleteBreakage(tx: Tx, tid: string, id: string) {
  const b = await tx.packagingBreakage.findFirst({ where: { id, tenantId: tid } });
  if (!b) throw new RuleError("Casse introuvable.");
  if (b.sourceType === "PackagingReturn") throw new RuleError("Cette casse vient d'un retour client : annulez le retour.");
  await reversePackaging(tx, tid, "PackagingBreakage", id);
  await tx.packagingBreakage.delete({ where: { id } });
}
