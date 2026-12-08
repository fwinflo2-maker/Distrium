// Rapports R01 à R20 (cahier des charges § 10.1). Chaque rapport renvoie un tableau ; ctx.db filtre l'entreprise.
import "server-only";
import type { Role } from "@prisma/client";
import type { Ctx } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { STATUSES } from "@/lib/rebates";
import type { StatementDetail } from "./rebates";

const n = (v: unknown) => (v == null ? 0 : Number(v));

export type ColType = "text" | "money" | "qty" | "date" | "datetime";
export interface ReportColumn { label: string; type?: ColType; total?: boolean }
export type Cell = string | number | Date | null;
export interface ReportData { columns: ReportColumn[]; rows: Cell[][]; note?: string }
export interface ReportParams { ctx: Ctx; from: Date; to: Date; depot: { depotId?: string }; userId: string | null; today: Date }
export interface Report {
  code: string; title: string; summary: string; roles: Role[];
  /** Rapport servi par un écran existant. */
  href?: string;
  /** Rapport d'un lot à venir. */
  later?: string;
  filters?: { period?: boolean; depot?: boolean; user?: boolean };
  run?: (p: ReportParams) => Promise<ReportData>;
}

const G: Role[] = ["ADMIN", "MANAGER"];
const GC: Role[] = [...G, "ACCOUNTANT"];
const text = (label: string): ReportColumn => ({ label });
const money = (label: string, total = true): ReportColumn => ({ label, type: "money", total });
const qty = (label: string, total = true): ReportColumn => ({ label, type: "qty", total });
const date = (label: string): ReportColumn => ({ label, type: "date" });

/** Regroupe et additionne : renvoie les groupes triés par la première valeur numérique décroissante. */
function group<T>(items: T[], key: (i: T) => string, values: (i: T) => number[]): [string, number[]][] {
  const m = new Map<string, number[]>();
  for (const i of items) {
    const k = key(i), v = values(i), cur = m.get(k);
    if (cur) v.forEach((x, j) => (cur[j] += x));
    else m.set(k, [...v]);
  }
  return [...m].sort((a, b) => b[1][0] - a[1][0]);
}
const names = async (rows: Promise<{ id: string; name: string }[]>) => {
  const m = new Map((await rows).map((r) => [r.id, r.name]));
  return (id: string | null | undefined) => (id ? m.get(id) ?? "—" : "—");
};
const sel = { select: { id: true, name: true } } as const;

const validatedSales = (p: ReportParams, extra: object = {}) => p.ctx.db.sale.findMany({
  where: { status: "VALIDATED", date: { gte: p.from, lt: p.to }, ...p.depot, ...(p.userId && { createdById: p.userId }), ...extra },
  include: { lines: true },
});
const cases = (s: { lines: { quantity: unknown }[] }) => s.lines.reduce((a, l) => a + n(l.quantity), 0);

async function rebateRows(p: ReportParams, direction: "received" | "granted") {
  const list = await p.ctx.db.rebateStatement.findMany({ where: { direction, status: { not: "cancelled" }, periodEnd: { gte: p.from }, periodStart: { lt: p.to } }, orderBy: { periodStart: "desc" } });
  const party = await names(direction === "received" ? p.ctx.db.supplier.findMany(sel) : p.ctx.db.customer.findMany(sel));
  return {
    columns: [text(direction === "received" ? "Brasseur" : "Client"), text("Règle"), date("Début"), date("Fin"), money(direction === "received" ? "Attendu" : "Calculé"), money(direction === "received" ? "Reçu" : "Réglé"), money("Écart"), text("Statut")],
    rows: list.map((s) => [party(s.partyId), (s.detail as unknown as StatementDetail).rule.name, s.periodStart, s.periodEnd, n(s.amount), n(s.settled), n(s.amount) - n(s.settled), STATUSES[s.status]]),
    note: "Relevés dont la période recoupe les dates choisies.",
  } satisfies ReportData;
}

export const REPORTS: Report[] = [
  { code: "R01", title: "Brouillard de caisse", summary: "Entrées, sorties et solde de la journée.", roles: [...GC, "CASHIER"], href: "/caisse/brouillard" },
  {
    code: "R02", title: "Ventes par jour", summary: "Nombre, casiers, HT, TVA, TTC et encaissé.", roles: GC, filters: { period: true, depot: true, user: true },
    run: async (p) => {
      const sales = await validatedSales(p);
      const rows = group(sales, (s) => s.date.toISOString().slice(0, 10), (s) => [1, cases(s), n(s.totalHT), n(s.totalVAT), n(s.totalTTC), n(s.paid)]);
      return { columns: [date("Jour"), qty("Ventes"), qty("Casiers"), money("HT"), money("TVA"), money("TTC"), money("Encaissé")], rows: rows.sort((a, b) => b[0].localeCompare(a[0])).map(([d, v]) => [new Date(d), ...v]) };
    },
  },
  {
    code: "R03", title: "Ventes par article", summary: "Casiers, chiffre d'affaires et marge.", roles: GC, filters: { period: true, depot: true, user: true },
    run: async (p) => {
      const sales = await validatedSales(p);
      const article = await names(p.ctx.db.article.findMany(sel));
      const margin = can(p.ctx.s.role, "margins");
      const rows = group(sales.flatMap((s) => s.lines), (l) => l.articleId, (l) => [n(l.amountHT), n(l.quantity), n(l.amountTTC), n(l.amountHT) - n(l.quantity) * n(l.unitCost)]);
      return {
        columns: [text("Article"), qty("Casiers"), money("CA HT"), money("CA TTC"), ...(margin ? [money("Marge brute")] : [])],
        rows: rows.map(([id, [ht, q, ttc, m]]) => [article(id), q, ht, ttc, ...(margin ? [m] : [])]),
      };
    },
  },
  {
    code: "R04", title: "Ventes par client", summary: "Casiers, chiffre d'affaires, payé et reste dû.", roles: [...GC, "SALES"], filters: { period: true, depot: true },
    run: async (p) => {
      const sales = await validatedSales(p, p.ctx.has("customers.own") ? { customer: { salesRepId: p.ctx.s.uid } } : {});
      const customer = await names(p.ctx.db.customer.findMany(sel));
      const rows = group(sales, (s) => s.customerId, (s) => [n(s.totalTTC), cases(s), n(s.paid), n(s.totalDue) - n(s.paid)]);
      return { columns: [text("Client"), qty("Casiers"), money("CA TTC"), money("Payé"), money("Reste dû")], rows: rows.map(([id, [ttc, q, paid, due]]) => [customer(id), q, ttc, paid, due]) };
    },
  },
  {
    code: "R05", title: "Ventes par commercial", summary: "Chiffre d'affaires, clients servis, nouveaux clients.", roles: G, filters: { period: true, depot: true },
    run: async (p) => {
      const [sales, customers, user] = await Promise.all([
        validatedSales(p),
        p.ctx.db.customer.findMany({ where: { isWalkIn: false }, select: { id: true, salesRepId: true, createdAt: true } }),
        names(p.ctx.db.user.findMany(sel)),
      ]);
      const rep = new Map(customers.map((c) => [c.id, c.salesRepId ?? ""]));
      const rows = group(sales, (s) => rep.get(s.customerId) ?? "", (s) => [n(s.totalTTC)]);
      return {
        columns: [text("Commercial"), money("CA TTC"), qty("Clients servis"), qty("Nouveaux clients")],
        rows: rows.map(([id, [ttc]]) => [
          id ? user(id) : "Sans commercial", ttc,
          new Set(sales.filter((s) => (rep.get(s.customerId) ?? "") === id).map((s) => s.customerId)).size,
          customers.filter((c) => (c.salesRepId ?? "") === id && c.createdAt >= p.from && c.createdAt < p.to).length,
        ]),
      };
    },
  },
  {
    code: "R06", title: "Achats par fournisseur", summary: "Casiers, montant et frais de chargement.", roles: GC, filters: { period: true, depot: true, user: true },
    run: async (p) => {
      const list = await p.ctx.db.purchase.findMany({ where: { status: "VALIDATED", date: { gte: p.from, lt: p.to }, ...p.depot, ...(p.userId && { createdById: p.userId }) }, include: { lines: true } });
      const supplier = await names(p.ctx.db.supplier.findMany(sel));
      const rows = group(list, (x) => x.supplierId, (x) => [n(x.totalGoods), x.lines.reduce((a, l) => a + n(l.qtyReceived), 0), n(x.loadingFees)]);
      return { columns: [text("Fournisseur"), qty("Casiers"), money("Marchandise"), money("Frais de chargement")], rows: rows.map(([id, [goods, q, fees]]) => [supplier(id), q, goods, fees]) };
    },
  },
  {
    code: "R07", title: "État du stock", summary: "Pleins, frigo et seuil d'alerte par article.", roles: [...G, "STOREKEEPER"], filters: { depot: true },
    run: async (p) => {
      const value = p.ctx.has("prices.read") && p.ctx.s.role !== "STOREKEEPER";
      const articles = await p.ctx.db.article.findMany({ where: { active: true }, orderBy: { name: "asc" } });
      const stocks = await p.ctx.db.stock.findMany({ where: p.depot });
      return {
        columns: [text("Article"), qty("Stock"), qty("Frigo", false), qty("Seuil", false), text("Statut"), ...(value ? [money("Valeur d'achat")] : [])],
        rows: articles.map((a) => {
          const s = stocks.filter((x) => x.articleId === a.id);
          const q = s.reduce((t, x) => t + n(x.quantity), 0);
          return [a.name, q, s.reduce((t, x) => t + n(x.fridgeQty), 0), n(a.alertThreshold), q <= 0 ? "Rupture" : q <= n(a.alertThreshold) ? "Sous le seuil" : "Correct", ...(value ? [q * n(a.purchasePrice)] : [])];
        }),
        note: "Situation à ce jour.",
      };
    },
  },
  {
    code: "R08", title: "Mouvements de stock", summary: "Entrées, sorties et solde par article.", roles: [...G, "STOREKEEPER"], filters: { period: true, depot: true, user: true },
    run: async (p) => {
      const moves = await p.ctx.db.stockMovement.findMany({ where: { createdAt: { gte: p.from, lt: p.to }, ...p.depot, ...(p.userId && { userId: p.userId }) } });
      const article = await names(p.ctx.db.article.findMany(sel));
      const rows = group(moves, (m) => m.articleId, (m) => [Math.max(0, n(m.quantity)), Math.min(0, n(m.quantity)), n(m.quantity)]);
      return { columns: [text("Article"), qty("Entrées"), qty("Sorties"), qty("Solde de la période")], rows: rows.map(([id, [i, o, net]]) => [article(id), i, -o, net]) };
    },
  },
  {
    code: "R09", title: "Écarts d'inventaire", summary: "Quantité et valeur des écarts validés.", roles: GC, filters: { period: true, depot: true },
    run: async (p) => {
      const list = await p.ctx.db.inventory.findMany({ where: { status: "VALIDATED", date: { gte: p.from, lt: p.to }, ...p.depot }, include: { lines: true }, orderBy: { date: "desc" } });
      const [article, packaging] = await Promise.all([names(p.ctx.db.article.findMany(sel)), names(p.ctx.db.packaging.findMany(sel))]);
      const rows: Cell[][] = list.flatMap((i) => i.lines.filter((l) => l.counted != null && n(l.counted) !== n(l.theoretical)).map((l) => {
        const gap = n(l.counted) - n(l.theoretical);
        return [i.number, i.date, l.articleId ? article(l.articleId) : packaging(l.packagingId), n(l.theoretical), n(l.counted), gap, gap * n(l.unitCost)];
      }));
      return { columns: [text("Inventaire"), date("Date"), text("Article ou emballage"), qty("Théorique", false), qty("Compté", false), qty("Écart"), money("Valeur")], rows };
    },
  },
  {
    code: "R10", title: "Pertes", summary: "Casse et pertes par motif.", roles: GC, filters: { period: true, depot: true, user: true },
    run: async (p) => {
      const list = await p.ctx.db.loss.findMany({ where: { status: "VALIDATED", date: { gte: p.from, lt: p.to }, ...p.depot, ...(p.userId && { createdById: p.userId }) } });
      const article = await names(p.ctx.db.article.findMany(sel));
      const rows = group(list, (l) => `${l.reason}|${l.articleId}`, (l) => [n(l.quantity) * n(l.unitCost), n(l.quantity)]);
      return { columns: [text("Motif"), text("Article"), qty("Quantité"), money("Valeur")], rows: rows.map(([k, [v, q]]) => { const [reason, id] = k.split("|"); return [reason, article(id), q, v]; }) };
    },
  },
  {
    code: "R11", title: "Emballages dehors", summary: "Par client et type, avec la valeur des cautions.", roles: [...GC, "CASHIER"],
    run: async (p) => {
      const list = await p.ctx.db.customerPackagingBalance.findMany({ where: { quantity: { not: 0 } } });
      const [customer, packagings] = await Promise.all([names(p.ctx.db.customer.findMany(sel)), p.ctx.db.packaging.findMany()]);
      const rows: Cell[][] = list.map((b) => {
        const pk = packagings.find((x) => x.id === b.packagingId);
        return [customer(b.customerId), pk?.name ?? "—", n(b.quantity), n(b.quantity) * n(pk?.depositPrice), b.lastMoveAt];
      }).sort((a, b) => String(a[0]).localeCompare(String(b[0]), "fr"));
      return { columns: [text("Client"), text("Emballage"), qty("Chez le client"), money("Valeur de la caution"), date("Dernier mouvement")], rows, note: "Situation à ce jour." };
    },
  },
  {
    code: "R12", title: "Échéancier des créances", summary: "Reste dû par tranche d'âge.", roles: GC, filters: { depot: true },
    run: async (p) => {
      const sales = await p.ctx.db.sale.findMany({ where: { status: "VALIDATED", paymentStatus: { not: "PAID" }, ...p.depot } });
      const customer = await names(p.ctx.db.customer.findMany(sel));
      const rows = group(sales, (s) => s.customerId, (s) => {
        const due = n(s.totalDue) - n(s.paid), age = Math.floor((p.today.getTime() - s.date.getTime()) / 86400_000);
        return [due, age <= 7 ? due : 0, age > 7 && age <= 30 ? due : 0, age > 30 && age <= 60 ? due : 0, age > 60 ? due : 0];
      });
      return { columns: [text("Client"), money("0 à 7 jours"), money("8 à 30 jours"), money("31 à 60 jours"), money("Plus de 60 jours"), money("Total")], rows: rows.filter(([, v]) => v[0] > 0).map(([id, [t, a, b, c, d]]) => [customer(id), a, b, c, d, t]), note: "Situation à ce jour." };
    },
  },
  { code: "R13", title: "Relevé de compte client", summary: "Ventes, paiements, cautions, ristournes et solde.", roles: [...GC, "CASHIER"], href: "/clients/releves" },
  { code: "R14", title: "Ristournes reçues", summary: "Attendu, reçu et écart par brasseur.", roles: GC, filters: { period: true }, run: (p) => rebateRows(p, "received") },
  { code: "R15", title: "Ristournes accordées", summary: "Par client : calculé et réglé.", roles: GC, filters: { period: true }, run: (p) => rebateRows(p, "granted") },
  {
    code: "R16", title: "Marge réelle", summary: "Ventes, coûts et ristournes sur la période.", roles: GC, filters: { period: true, depot: true },
    run: async (p) => {
      const [sales, purchases, rebates] = await Promise.all([
        validatedSales(p),
        p.ctx.db.purchase.findMany({ where: { status: "VALIDATED", date: { gte: p.from, lt: p.to }, ...p.depot }, select: { loadingFees: true } }),
        p.ctx.db.rebateStatement.findMany({ where: { status: { in: ["validated", "partially_settled", "settled"] }, periodEnd: { gte: p.from, lt: p.to } } }),
      ]);
      const ca = sales.reduce((a, s) => a + n(s.totalHT), 0);
      const cost = sales.reduce((a, s) => a + s.lines.reduce((t, l) => t + n(l.quantity) * n(l.unitCost), 0), 0);
      const fees = purchases.reduce((a, x) => a + n(x.loadingFees), 0);
      const sum = (d: string) => rebates.filter((r) => r.direction === d).reduce((a, r) => a + n(r.amount), 0);
      const received = sum("received"), granted = sum("granted");
      return {
        columns: [text("Élément"), money("Montant", false)],
        rows: [["Chiffre d'affaires HT", ca], ["Coût d'achat des ventes", -cost], ["Frais de chargement", -fees], ["Ristournes reçues", received], ["Ristournes accordées", -granted], ["Marge réelle", ca - cost - fees + received - granted]],
        note: "Ristournes : relevés validés dont la période se termine entre les dates choisies. Avec un dépôt choisi, elles restent celles de toute l'entreprise.",
      };
    },
  },
  {
    code: "R17", title: "Dépenses", summary: "Dépenses validées par catégorie.", roles: GC, filters: { period: true, depot: true, user: true },
    run: async (p) => {
      const list = await p.ctx.db.cashEntry.findMany({ where: { kind: "out", status: "validated", date: { gte: p.from, lt: p.to }, ...p.depot, ...(p.userId && { createdById: p.userId }) } });
      const rows = group(list, (e) => e.category, (e) => [n(e.amount), 1]);
      return { columns: [text("Catégorie"), qty("Opérations"), money("Montant")], rows: rows.map(([c, [a, k]]) => [c, k, a]) };
    },
  },
  {
    code: "R18", title: "TVA collectée", summary: "Base HT et TVA par mois.", roles: ["ADMIN", "ACCOUNTANT"], filters: { period: true, depot: true },
    run: async (p) => {
      const sales = await validatedSales(p);
      const rows = group(sales, (s) => s.date.toISOString().slice(0, 7), (s) => [n(s.totalHT), n(s.totalVAT)]);
      return { columns: [text("Mois"), money("Base HT"), money("TVA collectée")], rows: rows.sort((a, b) => b[0].localeCompare(a[0])).map(([m, v]) => [`${m.slice(5)}/${m.slice(0, 4)}`, ...v]) };
    },
  },
  { code: "R19", title: "Feuilles de route", summary: "Tournées de livraison.", roles: [...G, "DRIVER"], href: "/livraisons" },
  {
    code: "R20", title: "Journal d'activité", summary: "Qui a fait quoi, et quand.", roles: G, filters: { period: true, user: true },
    run: async (p) => {
      const list = await p.ctx.db.auditLog.findMany({ where: { createdAt: { gte: p.from, lt: p.to }, ...(p.userId && { userId: p.userId }) }, orderBy: { createdAt: "desc" }, take: 2000 });
      const user = await names(p.ctx.db.user.findMany(sel));
      return { columns: [{ label: "Date et heure", type: "datetime" }, text("Utilisateur"), text("Action"), text("Objet")], rows: list.map((l) => [l.createdAt, user(l.userId), l.action, l.entity ?? "—"]), note: list.length === 2000 ? "Affichage limité aux 2 000 dernières actions : réduisez la période." : undefined };
    },
  },
];

export const reportsFor = (role: Role) => REPORTS.filter((r) => r.roles.includes(role));
