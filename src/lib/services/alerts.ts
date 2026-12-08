// Alertes (cahier des charges § 11), calculées à la demande : rien à purger, jamais périmées.
import { tenantAccess } from "./subscription";
import "server-only";
import type { Role } from "@prisma/client";
import { tenantDb } from "@/lib/db";
import { periodBounds, projection, type Period } from "@/lib/rebates";
import { readSettings } from "@/lib/settings";
import { workDate } from "./dashboard";
import { linesFor, loadLines } from "./rebates";

export interface Alert { key: string; tone: "danger" | "warning"; label: string; href: string; count: number }
const n = (v: unknown) => (v == null ? 0 : Number(v));
const DAY = 86400_000;

export async function alertsFor(s: { tid: string; uid: string; role: Role; depotId: string | null; allDepots: boolean }): Promise<Alert[]> {
  const db = tenantDb(s.tid);
  const company = await db.company.findFirst();
  const cfg = readSettings(company?.settings);
  const today = workDate();
  const depot = s.depotId && !s.allDepots ? { depotId: s.depotId } : {};
  const is = (...roles: Role[]) => s.role === "ADMIN" || roles.includes(s.role);
  const out: Alert[] = [];
  const add = (key: string, count: number, tone: Alert["tone"], label: string, href: string) => { if (count > 0) out.push({ key, count, tone, label, href }); };

  if (is("MANAGER", "STOREKEEPER", "CASHIER")) {
    const [articles, stocks] = await Promise.all([db.article.findMany({ where: { active: true }, select: { id: true, alertThreshold: true } }), db.stock.findMany({ where: depot, select: { articleId: true, quantity: true } })]);
    const total = new Map<string, number>();
    for (const x of stocks) total.set(x.articleId, (total.get(x.articleId) ?? 0) + n(x.quantity));
    add("out", articles.filter((a) => (total.get(a.id) ?? 0) <= 0).length, "danger", "article(s) en rupture", s.role === "CASHIER" ? "/ventes" : "/stock");
    if (is("MANAGER", "STOREKEEPER")) add("low", articles.filter((a) => { const q = total.get(a.id) ?? 0; return q > 0 && q <= n(a.alertThreshold); }).length, "warning", "article(s) sous le seuil", "/stock");
  }

  if (is("MANAGER", "ACCOUNTANT", "SALES")) {
    const own = s.role === "SALES" ? { salesRepId: s.uid } : {};
    const unpaid = await db.sale.findMany({ where: { status: "VALIDATED", paymentStatus: { not: "PAID" }, customer: own }, select: { customerId: true, date: true, totalDue: true, paid: true, customer: { select: { creditLimit: true, paymentDays: true } } } });
    add("overdue", unpaid.filter((x) => x.date.getTime() + x.customer.paymentDays * DAY < today.getTime()).length, "warning", "facture(s) échue(s)", "/clients/creances");
    if (is("MANAGER", "SALES")) {
      const due = new Map<string, { due: number; limit: number }>();
      for (const x of unpaid) {
        const c = due.get(x.customerId) ?? { due: 0, limit: n(x.customer.creditLimit) };
        c.due += n(x.totalDue) - n(x.paid);
        due.set(x.customerId, c);
      }
      add("limit", [...due.values()].filter((c) => c.due > c.limit).length, "danger", "client(s) au-dessus du plafond de crédit", "/clients/creances");
    }
  }

  if (is("MANAGER", "CASHIER")) {
    const old = await db.customerPackagingBalance.count({ where: { quantity: { gt: 0 }, lastMoveAt: { lt: new Date(today.getTime() - cfg.packaging.unreturnedAlertDays * DAY) } } });
    add("empties", old, "warning", `solde(s) de vides sans mouvement depuis ${cfg.packaging.unreturnedAlertDays} jours`, "/emballages/soldes");
  }

  const drafts = await db.sale.count({ where: { status: "DRAFT", createdAt: { lt: new Date(Date.now() - DAY) }, ...(is("MANAGER") ? depot : { createdById: s.uid }) } });
  add("drafts", drafts, "warning", "brouillon(s) de plus de 24 h", "/ventes");

  if (is("MANAGER", "ACCOUNTANT")) {
    const gaps = await db.cashSession.findMany({ where: { closedAt: { gte: new Date(today.getTime() - 7 * DAY) }, ...depot }, select: { difference: true } });
    add("gap", gaps.filter((g) => Math.abs(n(g.difference)) > cfg.cash.closingGapThreshold).length, "danger", "écart(s) de caisse sur 7 jours", "/caisse");
    const debts = await db.purchase.findMany({ where: { status: "VALIDATED", dueDate: { lte: new Date(today.getTime() + 3 * DAY) }, ...depot }, select: { totalDue: true, paid: true } });
    add("supplier", debts.filter((p) => n(p.totalDue) - n(p.paid) > 0).length, "warning", "dette(s) fournisseur à échéance sous 3 jours", "/achats");
    if (company?.rebatesEnabled) add("recalc", await db.rebateStatement.count({ where: { needsRecalc: true, status: { not: "cancelled" } } }), "warning", "relevé(s) de ristourne à recalculer", "/ristournes");
  }

  if (is("MANAGER")) {
    const conflicts = await db.tourStop.findMany({ where: { status: "conflict", tour: { status: { not: "closed" } } }, select: { tourId: true } });
    add("conflict", conflicts.length, "danger", "livraison(s) en conflit à revoir", conflicts[0] ? `/livraisons/${conflicts[0].tourId}` : "/livraisons");
    add("expenses", await db.cashEntry.count({ where: { status: "to_validate", ...depot } }), "warning", "dépense(s) à valider", "/caisse/mouvements");
    if (company?.rebatesEnabled) out.push(...(await objectiveAlerts(s.tid, today)));
  }

  if (s.role === "SALES") {
    const idle = await db.customer.count({ where: { salesRepId: s.uid, status: "ACTIVE", isWalkIn: false, sales: { none: { status: "VALIDATED", date: { gte: new Date(today.getTime() - cfg.sales.inactiveCustomerDays * DAY) } } } } });
    add("idle", idle, "warning", `client(s) sans commande depuis ${cfg.sales.inactiveCustomerDays} jours`, "/clients");
  }

  if (s.role === "ADMIN") {
    const { phase, daysLeft } = await tenantAccess(s.tid);
    if (phase === "warning" || phase === "grace")
      out.push({ key: "subscription", count: 1, tone: phase === "grace" || (daysLeft ?? 9) <= 3 ? "danger" : "warning", label: phase === "grace" ? "abonnement échu : verrouillage imminent" : `abonnement : échéance dans ${daysLeft} jour(s)`, href: "/parametres" });
  }
  return out.sort((a, b) => Number(b.tone === "danger") - Number(a.tone === "danger"));
}

/** Objectifs brasseur : paliers 80 / 90 / 100 % et risque de ne pas atteindre au rythme actuel. */
async function objectiveAlerts(tid: string, today: Date): Promise<Alert[]> {
  const { prisma } = await import("@/lib/db");
  const rules = await prisma.rebateRule.findMany({ where: { tenantId: tid, active: true, direction: "received" } });
  const out: Alert[] = [];
  for (const r of rules.filter((x) => x.method === "target" && n(x.target) > 0)) {
    const { start, end } = periodBounds(r.period as Period, today);
    const lines = await loadLines(prisma, tid, "received", start, end);
    const mine = linesFor(r, rules, lines);
    const volume = mine.reduce((a, l) => a + (r.basis === "amount" ? l.amountHT : l.quantity), 0);
    const pct = (volume / n(r.target)) * 100;
    const risk = projection(volume, start, end, today) < n(r.target);
    const step = pct >= 100 ? "objectif atteint" : pct >= 90 ? "plus de 90 % atteints" : pct >= 80 ? "plus de 80 % atteints" : risk ? "risque de ne pas être atteint" : null;
    if (step) out.push({ key: `objective-${r.id}`, count: 1, tone: pct < 80 && risk ? "danger" : "warning", label: `${r.name} : ${step}`, href: "/ristournes/progression" });
  }
  return out;
}
