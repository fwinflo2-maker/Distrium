// Indicateurs des tableaux de bord (cahier des charges § 6). Toutes les requêtes filtrent tenantId (+ dépôt).
import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { computeRebate, type RuleCalc } from "@/lib/rebates";

const n = (v: unknown) => (v == null ? 0 : Number(v));

/** Date du jour au fuseau d'Afrique centrale (UTC+1), à minuit UTC pour les colonnes DATE. */
export function workDate(d = new Date()): Date {
  const local = new Date(d.getTime() + 3600_000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
}
const addDays = (d: Date, k: number) => new Date(d.getTime() + k * 86400_000);
const monthStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
const pct = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

export interface Scope { tenantId: string; depotId: string | null }

function depotFilter(alias: string, depotId: string | null) {
  return depotId ? Prisma.sql`AND ${Prisma.raw(alias)}.depotId = ${depotId}` : Prisma.empty;
}

async function salesSum(s: Scope, from: Date, to: Date) {
  const r = await prisma.$queryRaw<{ ttc: unknown; cnt: bigint }[]>`
    SELECT COALESCE(SUM(s.totalTTC),0) ttc, COUNT(*) cnt FROM Sale s
    WHERE s.tenantId = ${s.tenantId} AND s.status = 'VALIDATED' AND s.date >= ${from} AND s.date < ${to} ${depotFilter("s", s.depotId)}`;
  return { ttc: n(r[0]?.ttc), count: Number(r[0]?.cnt ?? 0) };
}

async function casesSum(s: Scope, from: Date, to: Date) {
  const r = await prisma.$queryRaw<{ q: unknown }[]>`
    SELECT COALESCE(SUM(l.quantity),0) q FROM SaleLine l JOIN Sale s ON s.id = l.saleId
    WHERE s.tenantId = ${s.tenantId} AND s.status = 'VALIDATED' AND s.date >= ${from} AND s.date < ${to} ${depotFilter("s", s.depotId)}`;
  return n(r[0]?.q);
}

export async function managerDashboard(s: Scope) {
  const today = workDate();
  const tomorrow = addDays(today, 1);
  const m0 = monthStart(today);
  const prevM0 = monthStart(addDays(m0, -1));
  const prevToDate = addDays(prevM0, Math.round((tomorrow.getTime() - m0.getTime()) / 86400_000));
  const d30 = addDays(today, -29);

  const [
    dayNow, dayPrevWeek, month, prevMonth, casesMonth, casesPrev,
    payToday, receivables, deposits, series, topArticles, topCustomers, lowStock, overLimit, staleDrafts, statements,
  ] = await Promise.all([
    salesSum(s, today, tomorrow),
    salesSum(s, addDays(today, -7), addDays(today, -6)),
    salesSum(s, m0, tomorrow),
    salesSum(s, prevM0, prevToDate),
    casesSum(s, m0, tomorrow),
    casesSum(s, prevM0, prevToDate),
    prisma.$queryRaw<{ mode: string; total: unknown }[]>`
      SELECT p.mode, COALESCE(SUM(p.amount),0) total FROM Payment p
      WHERE p.tenantId = ${s.tenantId} AND p.status = 'VALIDATED' AND p.date = ${today} ${depotFilter("p", s.depotId)} GROUP BY p.mode`,
    prisma.$queryRaw<{ total: unknown; old: unknown }[]>`
      SELECT COALESCE(SUM(s.totalDue - s.paid),0) total,
             COALESCE(SUM(CASE WHEN s.date < ${addDays(today, -30)} THEN s.totalDue - s.paid ELSE 0 END),0) old
      FROM Sale s WHERE s.tenantId = ${s.tenantId} AND s.status = 'VALIDATED' AND s.paymentStatus <> 'PAID' ${depotFilter("s", s.depotId)}`,
    prisma.$queryRaw<{ total: unknown; qty: unknown }[]>`
      SELECT COALESCE(SUM(b.quantity * pk.depositPrice),0) total, COALESCE(SUM(b.quantity),0) qty
      FROM CustomerPackagingBalance b JOIN Packaging pk ON pk.id = b.packagingId
      WHERE b.tenantId = ${s.tenantId} AND b.quantity > 0`,
    prisma.$queryRaw<{ d: Date; ttc: unknown; q: unknown }[]>`
      SELECT s.date d, COALESCE(SUM(s.totalTTC),0) ttc,
             (SELECT COALESCE(SUM(l.quantity),0) FROM SaleLine l JOIN Sale s2 ON s2.id = l.saleId
               WHERE s2.tenantId = ${s.tenantId} AND s2.status='VALIDATED' AND s2.date = s.date ${depotFilter("s2", s.depotId)}) q
      FROM Sale s WHERE s.tenantId = ${s.tenantId} AND s.status = 'VALIDATED' AND s.date >= ${d30} AND s.date < ${tomorrow} ${depotFilter("s", s.depotId)}
      GROUP BY s.date ORDER BY s.date`,
    prisma.$queryRaw<{ name: string; q: unknown; ttc: unknown }[]>`
      SELECT a.name, SUM(l.quantity) q, SUM(l.amountTTC) ttc FROM SaleLine l
      JOIN Sale s ON s.id = l.saleId JOIN Article a ON a.id = l.articleId
      WHERE s.tenantId = ${s.tenantId} AND s.status = 'VALIDATED' AND s.date >= ${m0} AND s.date < ${tomorrow} ${depotFilter("s", s.depotId)}
      GROUP BY a.id, a.name ORDER BY q DESC LIMIT 10`,
    prisma.$queryRaw<{ id: string; name: string; type: string; ttc: unknown; q: unknown; due: unknown; crates: unknown }[]>`
      SELECT c.id, c.name, ct.name type, SUM(s.totalTTC) ttc,
        (SELECT COALESCE(SUM(l.quantity),0) FROM SaleLine l JOIN Sale s3 ON s3.id=l.saleId WHERE s3.customerId=c.id AND s3.status='VALIDATED' AND s3.date >= ${m0}) q,
        (SELECT COALESCE(SUM(s2.totalDue - s2.paid),0) FROM Sale s2 WHERE s2.customerId = c.id AND s2.status='VALIDATED') due,
        (SELECT COALESCE(SUM(b.quantity),0) FROM CustomerPackagingBalance b WHERE b.customerId = c.id) crates
      FROM Sale s JOIN Customer c ON c.id = s.customerId JOIN CustomerType ct ON ct.id = c.customerTypeId
      WHERE s.tenantId = ${s.tenantId} AND s.status = 'VALIDATED' AND c.isWalkIn = false AND s.date >= ${m0} AND s.date < ${tomorrow} ${depotFilter("s", s.depotId)}
      GROUP BY c.id, c.name, ct.name ORDER BY ttc DESC LIMIT 10`,
    prisma.$queryRaw<{ name: string; stock: unknown; threshold: unknown; avg: unknown }[]>`
      SELECT a.name, COALESCE(SUM(st.quantity),0) stock, a.alertThreshold threshold,
        (SELECT COALESCE(SUM(l.quantity),0)/30 FROM SaleLine l JOIN Sale s ON s.id=l.saleId
          WHERE l.articleId = a.id AND s.status='VALIDATED' AND s.date >= ${d30}) avg
      FROM Article a LEFT JOIN Stock st ON st.articleId = a.id ${s.depotId ? Prisma.sql`AND st.depotId = ${s.depotId}` : Prisma.empty}
      WHERE a.tenantId = ${s.tenantId} AND a.active = true
      GROUP BY a.id, a.name, a.alertThreshold HAVING COALESCE(SUM(st.quantity),0) <= a.alertThreshold ORDER BY COALESCE(SUM(st.quantity),0) ASC LIMIT 8`,
    prisma.$queryRaw<{ name: string; due: unknown; lim: unknown }[]>`
      SELECT c.name, SUM(s.totalDue - s.paid) due, c.creditLimit lim FROM Customer c JOIN Sale s ON s.customerId = c.id
      WHERE c.tenantId = ${s.tenantId} AND s.status = 'VALIDATED' AND s.paymentStatus <> 'PAID'
      GROUP BY c.id, c.name, c.creditLimit HAVING SUM(s.totalDue - s.paid) > c.creditLimit ORDER BY SUM(s.totalDue - s.paid) - c.creditLimit DESC LIMIT 6`,
    prisma.sale.count({ where: { tenantId: s.tenantId, status: "DRAFT", createdAt: { lt: new Date(Date.now() - 86400_000) }, ...(s.depotId ? { depotId: s.depotId } : {}) } }),
    prisma.rebateStatement.groupBy({
      by: ["direction"], where: { tenantId: s.tenantId, status: { in: ["validated", "partially_settled"] } },
      _sum: { amount: true, settled: true },
    }),
  ]);

  // Objectifs brasseur de la période (règles reçues à objectif ou paliers)
  const rules = await prisma.rebateRule.findMany({ where: { tenantId: s.tenantId, active: true, direction: "received" } });
  const objectives = await Promise.all(rules.map(async (r) => {
    const { from, to, daysLeft } = periodBounds(r.period, today);
    const f = (r.filters ?? {}) as { supplierIds?: string[] };
    const vol = await prisma.$queryRaw<{ q: unknown; amt: unknown }[]>`
      SELECT COALESCE(SUM(l.qtyReceived),0) q, COALESCE(SUM(l.amount),0) amt FROM PurchaseLine l JOIN Purchase p ON p.id = l.purchaseId
      WHERE p.tenantId = ${s.tenantId} AND p.status = 'VALIDATED' AND p.date >= ${from} AND p.date < ${to}
      ${f.supplierIds?.length ? Prisma.sql`AND p.supplierId IN (${Prisma.join(f.supplierIds)})` : Prisma.empty}`;
    const quantity = n(vol[0]?.q);
    const input: RuleCalc = {
      method: r.method as RuleCalc["method"], basis: r.basis as RuleCalc["basis"], value: n(r.value), target: n(r.target),
      tiers: r.tiers as unknown as RuleCalc["tiers"], tierMode: r.tierMode as RuleCalc["tierMode"],
    };
    const res = computeRebate(input, { quantity, amountHT: n(vol[0]?.amt) });
    const target = r.method === "target" ? n(r.target) : null;
    return { name: r.name, method: r.method, quantity, target, progress: target ? (quantity / target) * 100 : null, estimate: res.amount, daysLeft };
  }));

  const recv = statements.find((x) => x.direction === "received");
  const grant = statements.find((x) => x.direction === "granted");
  const estimateReceived = objectives.reduce((a, o) => a + o.estimate, 0);

  return {
    today,
    caToday: { value: dayNow.ttc, count: dayNow.count, delta: pct(dayNow.ttc, dayPrevWeek.ttc) },
    caMonth: { value: month.ttc, delta: pct(month.ttc, prevMonth.ttc) },
    casesMonth: { value: casesMonth, delta: pct(casesMonth, casesPrev) },
    paymentsToday: payToday.map((p) => ({ key: p.mode, value: n(p.total) })),
    receivables: { total: n(receivables[0]?.total), over30: n(receivables[0]?.old) },
    deposits: { value: n(deposits[0]?.total), crates: n(deposits[0]?.qty) },
    rebatesToReceive: n(recv?._sum.amount) - n(recv?._sum.settled) + estimateReceived,
    rebatesToGrant: n(grant?._sum.amount) - n(grant?._sum.settled),
    series: series.map((r) => ({ date: new Date(r.d), ttc: n(r.ttc), cases: n(r.q) })),
    topArticles: topArticles.map((r) => ({ name: r.name, cases: n(r.q), ttc: n(r.ttc) })),
    topCustomers: topCustomers.map((r) => ({ id: r.id, name: r.name, type: r.type, ttc: n(r.ttc), cases: n(r.q), due: n(r.due), crates: n(r.crates) })),
    lowStock: lowStock.map((r) => {
      const stock = n(r.stock), avg = n(r.avg);
      return { name: r.name, stock, threshold: n(r.threshold), avg, days: avg > 0 ? stock / avg : null };
    }),
    overLimit: overLimit.map((r) => ({ name: r.name, due: n(r.due), limit: n(r.lim) })),
    staleDrafts,
    objectives,
  };
}

function periodBounds(period: string, today: Date) {
  const y = today.getUTCFullYear(), m = today.getUTCMonth();
  let from: Date, to: Date;
  if (period === "quarterly") { const q = Math.floor(m / 3) * 3; from = new Date(Date.UTC(y, q, 1)); to = new Date(Date.UTC(y, q + 3, 1)); }
  else if (period === "yearly") { from = new Date(Date.UTC(y, 0, 1)); to = new Date(Date.UTC(y + 1, 0, 1)); }
  else { from = new Date(Date.UTC(y, m, 1)); to = new Date(Date.UTC(y, m + 1, 1)); }
  return { from, to, daysLeft: Math.max(0, Math.round((to.getTime() - today.getTime()) / 86400_000) - 1) };
}

export async function cashierDashboard(s: Scope & { userId: string }) {
  const today = workDate();
  const tomorrow = addDays(today, 1);
  const [day, pays, session, recent, unpaid, empties] = await Promise.all([
    salesSum(s, today, tomorrow),
    prisma.payment.groupBy({ by: ["mode"], where: { tenantId: s.tenantId, status: "VALIDATED", date: today, ...(s.depotId ? { depotId: s.depotId } : {}) }, _sum: { amount: true } }),
    prisma.cashSession.findFirst({ where: { tenantId: s.tenantId, closedAt: null, ...(s.depotId ? { depotId: s.depotId } : {}) }, orderBy: { openedAt: "desc" } }),
    prisma.sale.findMany({ where: { tenantId: s.tenantId, createdById: s.userId, date: today }, include: { customer: true }, orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.sale.findMany({ where: { tenantId: s.tenantId, status: "VALIDATED", date: today, paymentStatus: { not: "PAID" }, ...(s.depotId ? { depotId: s.depotId } : {}) }, include: { customer: true }, take: 10 }),
    prisma.$queryRaw<{ q: unknown }[]>`
      SELECT COALESCE(SUM(l.goodQty),0) q FROM PackagingReturnLine l JOIN PackagingReturn r ON r.id = l.returnId
      WHERE r.tenantId = ${s.tenantId} AND r.status='VALIDATED' AND r.date = ${today}`,
  ]);
  const cashIn = n(pays.find((p) => p.mode === "cash")?._sum.amount);
  return {
    sales: day, payments: pays.map((p) => ({ key: p.mode, value: n(p._sum.amount) })),
    session, theoretical: session ? n(session.openingFloat) + cashIn : null,
    recent, unpaid, empties: n(empties[0]?.q),
  };
}

export async function storekeeperDashboard(s: Scope) {
  const today = workDate();
  const [stock, empties, receipts] = await Promise.all([
    prisma.$queryRaw<{ name: string; q: unknown; fridge: unknown; threshold: unknown; value: unknown }[]>`
      SELECT a.name, COALESCE(SUM(st.quantity),0) q, COALESCE(SUM(st.fridgeQty),0) fridge, a.alertThreshold threshold,
             COALESCE(SUM(st.quantity),0) * a.purchasePrice value
      FROM Article a LEFT JOIN Stock st ON st.articleId = a.id ${s.depotId ? Prisma.sql`AND st.depotId = ${s.depotId}` : Prisma.empty}
      WHERE a.tenantId = ${s.tenantId} AND a.active = true GROUP BY a.id, a.name, a.alertThreshold, a.purchasePrice ORDER BY a.name`,
    prisma.$queryRaw<{ name: string; empties: unknown; owed: unknown }[]>`
      SELECT pk.name, COALESCE(SUM(ps.empties),0) empties, COALESCE(SUM(ps.owedToSupplier),0) owed
      FROM Packaging pk LEFT JOIN PackagingStock ps ON ps.packagingId = pk.id ${s.depotId ? Prisma.sql`AND ps.depotId = ${s.depotId}` : Prisma.empty}
      WHERE pk.tenantId = ${s.tenantId} AND pk.returnable = true GROUP BY pk.id, pk.name`,
    prisma.purchase.count({ where: { tenantId: s.tenantId, date: today, ...(s.depotId ? { depotId: s.depotId } : {}) } }),
  ]);
  const rows = stock.map((r) => ({ name: r.name, qty: n(r.q), fridge: n(r.fridge), threshold: n(r.threshold), value: n(r.value) }));
  return {
    totalCases: rows.reduce((a, r) => a + r.qty, 0),
    value: rows.reduce((a, r) => a + r.value, 0),
    rows, empties: empties.map((e) => ({ name: e.name, empties: n(e.empties), owed: n(e.owed) })), receipts,
  };
}

/** Bandeau « À traiter aujourd'hui » : les exceptions qui demandent une action (cahier des charges § 11). */
export async function todoCounts(s: Scope) {
  const today = workDate();
  const stockJoin = s.depotId ? Prisma.sql`AND st.depotId = ${s.depotId}` : Prisma.empty;
  const [stock, over, overdue, drafts, expenses] = await Promise.all([
    prisma.$queryRaw<{ out: bigint; low: bigint }[]>`
      SELECT SUM(CASE WHEN q <= 0 THEN 1 ELSE 0 END) \`out\`, SUM(CASE WHEN q > 0 AND q <= th THEN 1 ELSE 0 END) low FROM (
        SELECT COALESCE(SUM(st.quantity),0) q, a.alertThreshold th FROM Article a LEFT JOIN Stock st ON st.articleId = a.id ${stockJoin}
        WHERE a.tenantId = ${s.tenantId} AND a.active = true GROUP BY a.id, a.alertThreshold) x`,
    prisma.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(*) n FROM (SELECT c.id FROM Customer c JOIN Sale s ON s.customerId = c.id
        WHERE c.tenantId = ${s.tenantId} AND s.status = 'VALIDATED' AND s.paymentStatus <> 'PAID'
        GROUP BY c.id, c.creditLimit HAVING SUM(s.totalDue - s.paid) > c.creditLimit) x`,
    prisma.$queryRaw<{ n: bigint; amt: unknown }[]>`
      SELECT COUNT(*) n, COALESCE(SUM(s.totalDue - s.paid),0) amt FROM Sale s JOIN Customer c ON c.id = s.customerId
      WHERE s.tenantId = ${s.tenantId} AND s.status = 'VALIDATED' AND s.paymentStatus <> 'PAID'
        AND DATE_ADD(s.date, INTERVAL c.paymentDays DAY) < ${today} ${depotFilter("s", s.depotId)}`,
    prisma.sale.count({ where: { tenantId: s.tenantId, status: "DRAFT", createdAt: { lt: new Date(Date.now() - 86400_000) }, ...(s.depotId ? { depotId: s.depotId } : {}) } }),
    prisma.cashEntry.count({ where: { tenantId: s.tenantId, status: "to_validate", ...(s.depotId ? { depotId: s.depotId } : {}) } }),
  ]);
  return {
    outOfStock: Number(stock[0]?.out ?? 0),
    lowStock: Number(stock[0]?.low ?? 0),
    overLimit: Number(over[0]?.n ?? 0),
    overdue: { count: Number(overdue[0]?.n ?? 0), amount: n(overdue[0]?.amt) },
    staleDrafts: drafts,
    expensesToValidate: expenses,
  };
}
