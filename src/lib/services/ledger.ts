// Écritures des flux (Lot 2) : numérotation, stock, emballages, encaissements, caisse.
// Toujours appelées dans une transaction (RG-DOC-02) avec le client brut et un tenantId explicite.
import "server-only";
import type { Prisma } from "@prisma/client";
import { readSettings } from "@/lib/settings";
import { allocate, docNumber, paymentStatus } from "@/lib/flows";
import { workDate } from "./dashboard";

export type Tx = Prisma.TransactionClient;
const n = (v: unknown) => (v == null ? 0 : Number(v));

export class RuleError extends Error {}

export async function companyOf(tx: Tx, tid: string) {
  const c = await tx.company.findUnique({ where: { tenantId: tid } });
  if (!c) throw new RuleError("Entreprise non configurée.");
  return { ...c, cfg: readSettings(c.settings) };
}

// ───────────────────────── Numérotation (RG-DOC-06) ─────────────────────────

const LAST: Record<string, (tx: Tx, tid: string, like: string) => Promise<string | null | undefined>> = {
  VTE: async (tx, tid, like) => (await tx.sale.findFirst({ where: { tenantId: tid, number: { startsWith: like } }, orderBy: { number: "desc" }, select: { number: true } }))?.number,
  CES: async (tx, tid, like) => (await tx.sale.findFirst({ where: { tenantId: tid, number: { startsWith: like } }, orderBy: { number: "desc" }, select: { number: true } }))?.number,
  ACH: async (tx, tid, like) => (await tx.purchase.findFirst({ where: { tenantId: tid, number: { startsWith: like } }, orderBy: { number: "desc" }, select: { number: true } }))?.number,
  PAI: async (tx, tid, like) => (await tx.payment.findFirst({ where: { tenantId: tid, number: { startsWith: like } }, orderBy: { number: "desc" }, select: { number: true } }))?.number,
  RET: async (tx, tid, like) => (await tx.packagingReturn.findFirst({ where: { tenantId: tid, number: { startsWith: like } }, orderBy: { number: "desc" }, select: { number: true } }))?.number,
  INV: async (tx, tid, like) => (await tx.inventory.findFirst({ where: { tenantId: tid, number: { startsWith: like } }, orderBy: { number: "desc" }, select: { number: true } }))?.number,
  PER: async (tx, tid, like) => (await tx.loss.findFirst({ where: { tenantId: tid, number: { startsWith: like } }, orderBy: { number: "desc" }, select: { number: true } }))?.number,
  DEP: async (tx, tid, like) => (await tx.cashEntry.findFirst({ where: { tenantId: tid, number: { startsWith: like } }, orderBy: { number: "desc" }, select: { number: true } }))?.number,
  VER: async (tx, tid, like) => (await tx.cashEntry.findFirst({ where: { tenantId: tid, number: { startsWith: like } }, orderBy: { number: "desc" }, select: { number: true } }))?.number,
};

/** Numéro continu par type, dépôt et année ; jamais réutilisé (la séquence ne recule pas). */
export async function nextNumber(tx: Tx, tid: string, docType: string, depotId: string, date: Date): Promise<string> {
  const [{ cfg }, depot] = await Promise.all([companyOf(tx, tid), tx.depot.findFirst({ where: { id: depotId, tenantId: tid } })]);
  if (!depot) throw new RuleError("Dépôt introuvable.");
  const prefix = cfg.numbering.prefixes[docType] ?? docType;
  const year = date.getUTCFullYear();
  const key = { tenantId_docType_depotId_year: { tenantId: tid, docType, depotId, year } };
  if (!(await tx.documentSequence.findUnique({ where: key }))) {
    const last = await LAST[docType]?.(tx, tid, `${prefix}-${depot.code}-${year}-`);
    const start = last ? Number(last.split("-").pop()) || 0 : 0;
    await tx.documentSequence.create({ data: { tenantId: tid, docType, depotId, year, last: start } });
  }
  const seq = await tx.documentSequence.update({ where: key, data: { last: { increment: 1 } } });
  return docNumber(prefix, depot.code, year, seq.last);
}

/** RG-DOC-07 : avant la dernière clôture de caisse ou le dernier inventaire validé, seul le gérant saisit. */
export async function assertDateOpen(tx: Tx, tid: string, depotId: string, date: Date, isManager: boolean) {
  if (isManager) return;
  const [cash, inventory] = await Promise.all([
    tx.cashSession.findFirst({ where: { tenantId: tid, depotId, closedAt: { not: null } }, orderBy: { closedAt: "desc" }, select: { closedAt: true } }),
    tx.inventory.findFirst({ where: { tenantId: tid, depotId, status: "VALIDATED" }, orderBy: { date: "desc" }, select: { date: true } }),
  ]);
  const limit = Math.max(cash?.closedAt ? workDate(cash.closedAt).getTime() : 0, inventory?.date.getTime() ?? 0);
  if (date.getTime() < limit) throw new RuleError("Cette date précède la dernière clôture de caisse ou le dernier inventaire : seul le gérant peut saisir ce document.");
}

// ───────────────────────── Stock ─────────────────────────

export interface StockMove { tid: string; depotId: string; articleId: string; qty: number; location?: "main" | "fridge"; type: string; sourceType: string; sourceId: string; userId?: string; allowNegative?: boolean; name?: string }

export async function moveStock(tx: Tx, m: StockMove) {
  const loc = m.location ?? "main";
  const field = loc === "fridge" ? "fridgeQty" : "quantity";
  const s = await tx.stock.upsert({
    where: { depotId_articleId: { depotId: m.depotId, articleId: m.articleId } },
    create: { tenantId: m.tid, depotId: m.depotId, articleId: m.articleId, [field]: m.qty },
    update: { [field]: { increment: m.qty } },
  });
  const after = n(s[field]);
  if (after < -1e-9 && !m.allowNegative) {
    const name = m.name ?? (await tx.article.findUnique({ where: { id: m.articleId }, select: { name: true } }))?.name ?? "cet article";
    throw new RuleError(`Stock ${loc === "fridge" ? "frigo " : ""}insuffisant pour ${name} : ${fmtQ(after - m.qty)} disponibles, ${fmtQ(-m.qty)} demandés.`);
  }
  await tx.stockMovement.create({ data: { tenantId: m.tid, depotId: m.depotId, articleId: m.articleId, type: m.type, quantity: m.qty, location: loc, sourceType: m.sourceType, sourceId: m.sourceId, userId: m.userId } });
  if (loc === "main") {
    const date = workDate();
    await tx.stockSnapshot.upsert({ where: { depotId_articleId_date: { depotId: m.depotId, articleId: m.articleId, date } }, create: { tenantId: m.tid, depotId: m.depotId, articleId: m.articleId, date, quantity: after }, update: { quantity: after } });
  }
  return after;
}

/** Retire exactement les mouvements de stock produits par un document (RG-DOC-03). */
export async function reverseStock(tx: Tx, tid: string, sourceType: string, sourceId: string, reason: string) {
  const moves = await tx.stockMovement.findMany({ where: { tenantId: tid, sourceType, sourceId } });
  for (const m of moves) {
    const field = m.location === "fridge" ? "fridgeQty" : "quantity";
    const s = await tx.stock.update({ where: { depotId_articleId: { depotId: m.depotId, articleId: m.articleId } }, data: { [field]: { decrement: m.quantity } } });
    if (n(s[field]) < -1e-9) {
      const a = await tx.article.findUnique({ where: { id: m.articleId }, select: { name: true } });
      throw new RuleError(`${reason} : le stock de ${a?.name ?? "cet article"} est devenu insuffisant (${fmtQ(n(s[field]) + n(m.quantity))} en stock, ${fmtQ(n(m.quantity))} à retirer). Les marchandises ont déjà été vendues.`);
    }
    if (m.location === "main") {
      const date = workDate();
      await tx.stockSnapshot.upsert({ where: { depotId_articleId_date: { depotId: m.depotId, articleId: m.articleId, date } }, create: { tenantId: tid, depotId: m.depotId, articleId: m.articleId, date, quantity: s.quantity }, update: { quantity: s.quantity } });
    }
  }
  await tx.stockMovement.deleteMany({ where: { tenantId: tid, sourceType, sourceId } });
}

// ───────────────────────── Emballages ─────────────────────────

export interface PackMove { tid: string; depotId: string; packagingId: string; type: string; sourceType: string; sourceId: string; userId?: string; customerId?: string | null; supplierId?: string | null; customerDelta?: number; emptiesDelta?: number; owedDelta?: number }

/** Mouvement d'emballages : solde client (+ = sortis chez le client), vides au dépôt, dû au brasseur. */
export async function movePackaging(tx: Tx, m: PackMove) {
  const qty = m.customerDelta ?? m.emptiesDelta ?? m.owedDelta ?? 0;
  if (m.customerId && m.customerDelta) {
    await tx.customerPackagingBalance.upsert({
      where: { customerId_packagingId: { customerId: m.customerId, packagingId: m.packagingId } },
      create: { tenantId: m.tid, customerId: m.customerId, packagingId: m.packagingId, quantity: m.customerDelta, lastMoveAt: new Date() },
      update: { quantity: { increment: m.customerDelta }, lastMoveAt: new Date() },
    });
  }
  if (m.emptiesDelta || m.owedDelta) {
    const s = await tx.packagingStock.upsert({
      where: { depotId_packagingId: { depotId: m.depotId, packagingId: m.packagingId } },
      create: { tenantId: m.tid, depotId: m.depotId, packagingId: m.packagingId, empties: m.emptiesDelta ?? 0, owedToSupplier: m.owedDelta ?? 0 },
      update: { empties: { increment: m.emptiesDelta ?? 0 }, owedToSupplier: { increment: m.owedDelta ?? 0 } },
    });
    if (n(s.empties) < -1e-9) {
      const p = await tx.packaging.findUnique({ where: { id: m.packagingId }, select: { name: true } });
      throw new RuleError(`Vides insuffisants au dépôt pour ${p?.name ?? "cet emballage"} : ${fmtQ(n(s.empties) - (m.emptiesDelta ?? 0))} présents.`);
    }
  }
  await tx.packagingMovement.create({ data: { tenantId: m.tid, depotId: m.depotId, packagingId: m.packagingId, customerId: m.customerId ?? null, supplierId: m.supplierId ?? null, type: m.type, quantity: qty, sourceType: m.sourceType, sourceId: m.sourceId, userId: m.userId } });
}

/** Annule les mouvements d'emballages d'un document (solde client, vides, dû brasseur). */
export async function reversePackaging(tx: Tx, tid: string, sourceType: string, sourceId: string) {
  const moves = await tx.packagingMovement.findMany({ where: { tenantId: tid, sourceType, sourceId } });
  for (const m of moves) {
    const q = n(m.quantity);
    if (m.customerId && ["out_deposit", "return", "return_broken"].includes(m.type))
      await tx.customerPackagingBalance.update({ where: { customerId_packagingId: { customerId: m.customerId, packagingId: m.packagingId } }, data: { quantity: { decrement: q } } });
    const empties = EMPTIES_EFFECT[m.type]?.(q) ?? 0, owed = OWED_EFFECT[m.type]?.(q) ?? 0;
    if (empties || owed) {
      const s = await tx.packagingStock.update({ where: { depotId_packagingId: { depotId: m.depotId, packagingId: m.packagingId } }, data: { empties: { decrement: empties }, owedToSupplier: { decrement: owed } } });
      if (n(s.empties) < -1e-9) throw new RuleError("Annulation impossible : les vides concernés ont déjà quitté le dépôt.");
    }
  }
  await tx.packagingMovement.deleteMany({ where: { tenantId: tid, sourceType, sourceId } });
}
// Effet de chaque type de mouvement, pour pouvoir le retirer exactement.
const EMPTIES_EFFECT: Record<string, (q: number) => number> = { return: (q) => -q, supplier_return: (q) => q, breakage: (q) => q, inventory: (q) => q, sale_return_empties: (q) => q };
const OWED_EFFECT: Record<string, (q: number) => number> = { supplier_receipt: (q) => q, supplier_return: (q) => q };

// ───────────────────────── Caisse ─────────────────────────

export async function openCashSession(tx: Tx, tid: string, depotId: string, userId: string) {
  const { cfg } = await companyOf(tx, tid);
  return tx.cashSession.findFirst({ where: { tenantId: tid, depotId, closedAt: null, ...(cfg.cash.singleRegister ? {} : { userId }) }, orderBy: { openedAt: "desc" } });
}

export async function requireCash(tx: Tx, tid: string, depotId: string, userId: string) {
  const s = await openCashSession(tx, tid, depotId, userId);
  if (!s) throw new RuleError("La caisse est fermée : ouvrez-la avant d'encaisser ou de sortir des espèces (Caisse › Ouverture / clôture).");
  return s;
}

/** Solde théorique d'une session : fond + encaissements espèces + entrées − sorties validées et versements. */
export async function sessionBalance(tx: Tx, tid: string, sessionId: string) {
  const s = await tx.cashSession.findUniqueOrThrow({ where: { id: sessionId } });
  const [pay, entries] = await Promise.all([
    tx.payment.groupBy({ by: ["mode"], where: { tenantId: tid, cashSessionId: sessionId, status: "VALIDATED" }, _sum: { amount: true } }),
    tx.cashEntry.findMany({ where: { tenantId: tid, cashSessionId: sessionId, status: { not: "cancelled" } } }),
  ]);
  const cashIn = n(pay.find((p) => p.mode === "cash")?._sum.amount);
  let inn = 0, out = 0;
  for (const e of entries) {
    if (e.kind === "in") inn += n(e.amount);
    else if (e.kind === "bank_deposit" || e.status === "validated") out += n(e.amount);
  }
  const byMode = Object.fromEntries(pay.map((p) => [p.mode, n(p._sum.amount)]));
  return { opening: n(s.openingFloat), cashIn, inn, out, expected: n(s.openingFloat) + cashIn + inn - out, byMode };
}

/** Clôture (§ 7.8.3) : au-delà du seuil, l'écart exige un motif et rien n'est enregistré sans lui. */
export async function closeCashSession(tx: Tx, tid: string, sessionId: string, d: { counted: number; reason: string; countDetail: Record<string, number> }) {
  const s = await tx.cashSession.findFirst({ where: { id: sessionId, tenantId: tid, closedAt: null } });
  if (!s) throw new RuleError("Cette caisse est déjà clôturée.");
  const { cfg } = await companyOf(tx, tid);
  const bal = await sessionBalance(tx, tid, s.id);
  const diff = d.counted - bal.expected;
  const result = { diff, expected: bal.expected, counted: d.counted };
  if (Math.abs(diff) > cfg.cash.closingGapThreshold && d.reason.trim().length < 3) return { ...result, needReason: true };
  await tx.cashSession.update({ where: { id: s.id }, data: { closedAt: new Date(), expected: bal.expected, counted: d.counted, countDetail: { ...d.countDetail, mobileExpected: bal.byMode.mobile_money ?? 0 }, difference: diff, differenceReason: d.reason.trim() || null } });
  return { ...result, needReason: false };
}

// ───────────────────────── Encaissements ─────────────────────────

export interface PayInput { tid: string; depotId: string; customerId: string; amount: number; mode: string; reference?: string | null; date: Date; userId: string; saleIds?: string[]; decimals: number; allowSurplus?: boolean }

/** Paiement client : affectation aux ventes impayées (RG-PAI-01, 02), surplus en avoir (RG-PAI-03), caisse ouverte pour les espèces (RG-PAI-04). */
export async function recordPayment(tx: Tx, p: PayInput) {
  if (!(p.amount > 0)) throw new RuleError("Saisissez un montant supérieur à zéro.");
  const session = p.mode === "cash" ? await requireCash(tx, p.tid, p.depotId, p.userId) : null;
  const customer = await tx.customer.findFirstOrThrow({ where: { id: p.customerId, tenantId: p.tid } });
  if (p.mode === "credit" && n(customer.creditBalance) + 0.005 < p.amount)
    throw new RuleError(`Avoir insuffisant : ce client dispose de ${n(customer.creditBalance)} seulement.`);
  const open = await tx.sale.findMany({ where: { tenantId: p.tid, customerId: p.customerId, status: "VALIDATED", paymentStatus: { not: "PAID" }, ...(p.saleIds && { id: { in: p.saleIds } }) }, select: { id: true, date: true, totalDue: true, paid: true } });
  const { allocations, surplus } = allocate(p.amount, open.map((s) => ({ id: s.id, date: s.date, due: n(s.totalDue) - n(s.paid) })), p.decimals);
  if (surplus > 0 && (customer.isWalkIn || p.mode === "credit" || p.allowSurplus === false))
    throw new RuleError(`Le montant dépasse le reste dû de ${surplus}. ${customer.isWalkIn ? "Le client comptant ne peut pas garder d'avoir." : "Réduisez le montant."}`);
  const number = await nextNumber(tx, p.tid, "PAI", p.depotId, p.date);
  const pay = await tx.payment.create({
    data: { tenantId: p.tid, depotId: p.depotId, number, date: p.date, customerId: p.customerId, amount: p.amount, mode: p.mode, reference: p.reference ?? null, cashSessionId: session?.id ?? null, createdById: p.userId, allocations: { create: allocations } },
  });
  for (const a of allocations) {
    const s = await tx.sale.update({ where: { id: a.saleId }, data: { paid: { increment: a.amount } } });
    await tx.sale.update({ where: { id: s.id }, data: { paymentStatus: paymentStatus(n(s.totalDue), n(s.paid)) } });
  }
  const credit = (p.mode === "credit" ? -p.amount : 0) + surplus;
  if (credit) await tx.customer.update({ where: { id: p.customerId }, data: { creditBalance: { increment: credit } } });
  return { payment: pay, surplus };
}

/** Annulation d'un paiement (RG-PAI-05) : rétablit le reste dû des ventes et retire l'avoir créé. */
export async function reversePayment(tx: Tx, tid: string, paymentId: string, userId: string, reason: string) {
  const p = await tx.payment.findFirst({ where: { id: paymentId, tenantId: tid }, include: { allocations: true } });
  if (!p || p.status !== "VALIDATED") throw new RuleError("Paiement introuvable ou déjà annulé.");
  if (p.mode === "cash" && p.cashSessionId) {
    const s = await tx.cashSession.findUnique({ where: { id: p.cashSessionId } });
    if (s?.closedAt) throw new RuleError("La caisse de ce paiement est clôturée : enregistrez plutôt une sortie de caisse.");
  }
  for (const a of p.allocations) {
    const s = await tx.sale.update({ where: { id: a.saleId }, data: { paid: { decrement: a.amount } } });
    await tx.sale.update({ where: { id: s.id }, data: { paymentStatus: paymentStatus(n(s.totalDue), n(s.paid)) } });
  }
  const surplus = n(p.amount) - p.allocations.reduce((x, a) => x + n(a.amount), 0);
  const credit = (p.mode === "credit" ? n(p.amount) : 0) - surplus;
  if (credit) {
    const c = await tx.customer.update({ where: { id: p.customerId }, data: { creditBalance: { increment: credit } } });
    if (n(c.creditBalance) < -0.005) throw new RuleError("L'avoir créé par ce paiement a déjà été utilisé : annulez d'abord la vente qui l'a consommé.");
  }
  await tx.payment.update({ where: { id: p.id }, data: { status: "CANCELLED", cancelledById: userId, cancelledAt: new Date(), cancelReason: reason } });
  return p;
}

function fmtQ(v: number) {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(v);
}
