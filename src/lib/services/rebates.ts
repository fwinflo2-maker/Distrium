// Ristournes (§ 8) : calcul de période, validation, règlements.
import "server-only";
import type { Prisma, PrismaClient, RebateRule } from "@prisma/client";
import { computePerOperation, computeRebate, matches, periodBounds, settlementStatus, sumVolume, type Filters, type Period, type RebateLine, type RuleCalc } from "@/lib/rebates";
import { companyOf, nextNumber, requireCash, RuleError, sessionBalance, type Tx } from "./ledger";
import { workDate } from "./dashboard";

const n = (v: unknown) => (v == null ? 0 : Number(v));
type Db = Tx | PrismaClient;

export interface Conditions { upToDate?: boolean; minReturnPct?: number }
export interface Settlement { date: string; amount: number; mode: string; reference?: string | null; note?: string | null; userId: string }
export interface StatementDetail {
  rule: { name: string; method: string; basis: string; value: number; tiers?: unknown; tierMode?: string | null; target?: number | null; period: string };
  lines: { label: string; base: number; value: number; amount: number }[];
  progress: number | null;
  blocked?: string | null;
  settlements?: Settlement[];
  gapNote?: string | null;
  cancelReason?: string | null;
}

export const ruleCalc = (r: RebateRule): RuleCalc => ({
  method: r.method as RuleCalc["method"], basis: r.basis as RuleCalc["basis"], value: n(r.value),
  tiers: r.tiers as unknown as RuleCalc["tiers"], tierMode: r.tierMode as RuleCalc["tierMode"], target: r.target == null ? null : n(r.target),
});

/** Lignes validées d'une période : achats pour les ristournes reçues, ventes pour les accordées (RG-RIS-01). */
export async function loadLines(db: Db, tid: string, direction: string, from: Date, to: Date): Promise<(RebateLine & { date: Date })[]> {
  const date = { gte: from, lte: to };
  const articles = new Map((await db.article.findMany({ where: { tenantId: tid }, select: { id: true, supplierId: true, categoryId: true } })).map((a) => [a.id, a]));
  const art = (id: string) => ({ articleId: id, supplierId: articles.get(id)?.supplierId ?? "", categoryId: articles.get(id)?.categoryId ?? "" });
  if (direction === "received") {
    const docs = await db.purchase.findMany({ where: { tenantId: tid, status: "VALIDATED", sourceSaleId: null, date }, select: { id: true, date: true, supplierId: true, lines: true } });
    return docs.flatMap((d) => d.lines.map((l) => ({ ...art(l.articleId), supplierId: d.supplierId, documentId: d.id, date: d.date, quantity: n(l.qtyReceived), amountHT: n(l.amount) })));
  }
  const docs = await db.sale.findMany({ where: { tenantId: tid, status: "VALIDATED", kind: { not: "TRANSFER_OUT" }, date, customer: { isWalkIn: false } }, select: { id: true, date: true, customerId: true, customer: { select: { customerTypeId: true } }, lines: true } });
  return docs.flatMap((d) => d.lines.map((l) => ({ ...art(l.articleId), documentId: d.id, date: d.date, customerId: d.customerId, customerTypeId: d.customer.customerTypeId, quantity: n(l.quantity), amountHT: n(l.amountHT) })));
}

const validAt = (r: RebateRule, d: Date) => d >= r.startDate && (!r.endDate || d <= r.endDate);

/** Lignes comptées pour une règle : filtres, validité, et priorité à la première règle exclusive (RG-RIS-03). */
export function linesFor<L extends RebateLine & { date: Date }>(rule: RebateRule, all: RebateRule[], lines: L[]): L[] {
  const exclusives = all.filter((r) => r.exclusive && r.active && r.direction === rule.direction);
  return lines.filter((l) => {
    if (!validAt(rule, l.date) || !matches(l, rule.filters as Filters | null)) return false;
    const owner = exclusives.find((r) => validAt(r, l.date) && matches(l, r.filters as Filters | null));
    return !owner || owner.id === rule.id;
  });
}

/** Ristourne attendue sur un achat, pour information : règles « par casier » et « pourcentage » (les paliers dépendent de toute la période). */
export async function expectedRebate(db: Db, tid: string, purchase: { id: string; date: Date; supplierId: string; lines: { articleId: string; qtyReceived: unknown; amount: unknown }[] }, decimals = 0) {
  const rules = await db.rebateRule.findMany({ where: { tenantId: tid, direction: "received" } });
  const articles = new Map((await db.article.findMany({ where: { tenantId: tid, id: { in: purchase.lines.map((l) => l.articleId) } }, select: { id: true, categoryId: true } })).map((a) => [a.id, a]));
  const lines = purchase.lines.map((l) => ({ articleId: l.articleId, categoryId: articles.get(l.articleId)?.categoryId ?? "", supplierId: purchase.supplierId, documentId: purchase.id, date: purchase.date, quantity: n(l.qtyReceived), amountHT: n(l.amount) }));
  return rules.filter((r) => r.active && (r.method === "per_unit" || r.method === "percent"))
    .reduce((sum, r) => sum + computeRebate(ruleCalc(r), sumVolume(linesFor(r, rules, lines)), decimals).amount, 0);
}

/** Conditions d'une règle accordée : client à jour, taux de retour des vides. */
async function blockedReason(db: Db, tid: string, customerId: string, c: Conditions | null, from: Date, to: Date): Promise<string | null> {
  if (c?.upToDate) {
    const customer = await db.customer.findFirst({ where: { id: customerId, tenantId: tid }, select: { paymentDays: true } });
    const limit = new Date(workDate().getTime() - (customer?.paymentDays ?? 0) * 86400_000);
    if (await db.sale.count({ where: { tenantId: tid, customerId, status: "VALIDATED", paymentStatus: { not: "PAID" }, date: { lt: limit } } })) return "Client non à jour de ses paiements";
  }
  if (c?.minReturnPct) {
    const moves = await db.packagingMovement.findMany({ where: { tenantId: tid, customerId, createdAt: { gte: from, lt: new Date(to.getTime() + 86400_000) } }, select: { type: true, quantity: true } });
    const out = moves.filter((m) => m.type === "out_deposit").reduce((s, m) => s + Math.max(0, n(m.quantity)), 0);
    const back = moves.filter((m) => m.type === "return").reduce((s, m) => s + Math.abs(n(m.quantity)), 0);
    if (out > 0 && (back / out) * 100 < c.minReturnPct) return `Vides rendus à ${Math.round((back / out) * 100)} % (minimum ${c.minReturnPct} %)`;
  }
  return null;
}

/**
 * « Calculer les ristournes de la période » : un relevé « calculé » par règle et par partenaire.
 * Les relevés déjà validés sont figés (RG-RIS-04).
 */
export async function calculatePeriod(tx: Tx, tid: string, direction: "received" | "granted", date: Date) {
  const company = await companyOf(tx, tid);
  const rules = await tx.rebateRule.findMany({ where: { tenantId: tid, direction }, orderBy: { createdAt: "asc" } });
  let created = 0, frozen = 0;
  for (const rule of rules.filter((r) => r.active)) {
    const period = rule.period as Period;
    const { start, end } = periodBounds(period === "operation" ? "monthly" : period, date);
    if (rule.startDate > end || (rule.endDate && rule.endDate < start)) continue;
    const lines = linesFor(rule, rules, await loadLines(tx, tid, direction, start, end));
    const parties = new Map<string, typeof lines>();
    for (const l of lines) {
      const key = direction === "received" ? l.supplierId : l.customerId!;
      parties.set(key, [...(parties.get(key) ?? []), l]);
    }
    const existing = await tx.rebateStatement.findMany({ where: { tenantId: tid, ruleId: rule.id, periodStart: start, status: { not: "cancelled" } } });
    for (const partyId of new Set([...parties.keys(), ...existing.map((e) => e.partyId)])) {
      const old = existing.find((e) => e.partyId === partyId);
      if (old && old.status !== "calculated") { frozen++; continue; }
      const mine = parties.get(partyId) ?? [];
      const calc = ruleCalc(rule);
      let res;
      if (period === "operation") {
        const docs = new Map<string, RebateLine[]>();
        for (const l of mine) docs.set(l.documentId, [...(docs.get(l.documentId) ?? []), l]);
        res = computePerOperation(calc, [...docs.values()].map(sumVolume), company.currencyDecimals);
      } else res = computeRebate(calc, sumVolume(mine), company.currencyDecimals);
      const blocked = direction === "granted" && res.amount > 0 ? await blockedReason(tx, tid, partyId, rule.conditions as Conditions | null, start, end) : null;
      const amount = blocked ? 0 : res.amount;
      // Un relevé à zéro n'a d'intérêt que s'il explique un blocage.
      if (amount <= 0 && !blocked) {
        if (old) await tx.rebateStatement.delete({ where: { id: old.id } });
        continue;
      }
      const detail: StatementDetail = {
        rule: { name: rule.name, method: rule.method, basis: rule.basis, value: calc.value, tiers: calc.tiers, tierMode: rule.tierMode, target: calc.target, period: rule.period },
        lines: res.lines, progress: res.progress, blocked,
      };
      const data = { volume: res.volume, amount, detail: detail as unknown as Prisma.InputJsonValue, needsRecalc: false };
      if (old) await tx.rebateStatement.update({ where: { id: old.id }, data });
      else await tx.rebateStatement.create({ data: { ...data, tenantId: tid, ruleId: rule.id, direction, partyId, periodStart: start, periodEnd: end } });
      created++;
    }
  }
  return { created, frozen };
}

/** RG-RIS-02 : un document annulé après calcul rend les relevés concernés « à recalculer ». */
export async function markRecalc(tx: Tx, tid: string, direction: "received" | "granted", partyId: string, date: Date) {
  await tx.rebateStatement.updateMany({ where: { tenantId: tid, direction, partyId, periodStart: { lte: date }, periodEnd: { gte: date }, status: { not: "cancelled" } }, data: { needsRecalc: true } });
}

async function statementOf(tx: Tx, tid: string, id: string) {
  const s = await tx.rebateStatement.findFirst({ where: { id, tenantId: tid } });
  if (!s) throw new RuleError("Relevé introuvable.");
  return { s, detail: s.detail as unknown as StatementDetail };
}

export async function validateStatement(tx: Tx, tid: string, id: string, userId: string) {
  const { s } = await statementOf(tx, tid, id);
  if (s.status !== "calculated") throw new RuleError("Ce relevé n'est pas à valider.");
  if (s.needsRecalc) throw new RuleError("Des documents ont changé depuis le calcul : recalculez la période avant de valider.");
  if (n(s.amount) <= 0) throw new RuleError("Rien à valider : le montant est nul.");
  await tx.rebateStatement.update({ where: { id }, data: { status: "validated", validatedById: userId, validatedAt: new Date() } });
}

export async function cancelStatement(tx: Tx, tid: string, id: string, reason: string) {
  const { s, detail } = await statementOf(tx, tid, id);
  if (s.status === "cancelled") throw new RuleError("Ce relevé est déjà annulé.");
  if (n(s.settled) > 0) throw new RuleError("Des règlements sont enregistrés sur ce relevé : il ne peut plus être annulé.");
  await tx.rebateStatement.update({ where: { id }, data: { status: "cancelled", detail: { ...detail, cancelReason: reason } as unknown as Prisma.InputJsonValue } });
}

/**
 * Règlement (RG-RIS-05 et 06). Accordée : espèces (sortie de caisse) ou avoir client.
 * Reçue : montant réellement versé par le brasseur ; `close` solde le relevé malgré un écart justifié.
 */
export async function settleStatement(tx: Tx, tid: string, userId: string, id: string, p: { depotId: string; amount: number; mode: string; reference?: string | null; note?: string | null; close?: boolean }) {
  const { s, detail } = await statementOf(tx, tid, id);
  if (!["validated", "partially_settled"].includes(s.status)) throw new RuleError("Validez le relevé avant de le régler.");
  const rest = n(s.amount) - n(s.settled);
  const granted = s.direction === "granted";
  if (!(p.amount > 0) && !(p.close && !granted)) throw new RuleError("Saisissez un montant supérieur à zéro.");
  if (granted && p.amount > rest + 0.005) throw new RuleError(`Le montant dépasse le reste à reverser (${rest}).`);
  if (p.close && !granted && p.amount + 0.005 < rest && !p.note) throw new RuleError("Justifiez l'écart pour solder le relevé.");
  const date = workDate();
  if (p.amount > 0 && p.mode === "cash") {
    const session = await requireCash(tx, tid, p.depotId, userId);
    if (granted && (await sessionBalance(tx, tid, session.id)).expected < p.amount) throw new RuleError("Espèces insuffisantes en caisse.");
    await tx.cashEntry.create({ data: {
      tenantId: tid, depotId: p.depotId, cashSessionId: session.id, date, kind: granted ? "out" : "in", category: "Ristourne", amount: p.amount, mode: "cash", status: "validated",
      label: `Ristourne ${detail.rule.name}`, number: await nextNumber(tx, tid, "DEP", p.depotId, date), sourceType: "RebateStatement", sourceId: s.id, createdById: userId, validatedById: userId, validatedAt: new Date(),
    } });
  } else if (p.amount > 0 && granted && p.mode === "credit") {
    await tx.customer.update({ where: { id: s.partyId }, data: { creditBalance: { increment: p.amount } } });
  } else if (granted && p.mode !== "credit") {
    throw new RuleError("Une ristourne accordée se règle en espèces ou en avoir.");
  }
  const settled = n(s.settled) + p.amount;
  const next: StatementDetail = {
    ...detail,
    settlements: p.amount > 0 ? [...(detail.settlements ?? []), { date: date.toISOString().slice(0, 10), amount: p.amount, mode: p.mode, reference: p.reference, note: p.note, userId }] : detail.settlements,
    gapNote: p.close && !granted ? p.note ?? detail.gapNote : detail.gapNote,
  };
  await tx.rebateStatement.update({ where: { id }, data: { settled, status: p.close && !granted ? "settled" : settlementStatus(n(s.amount), settled), detail: next as unknown as Prisma.InputJsonValue } });
}
