// Export complet des données de l'entreprise en Excel (§ 9.3 « Données », § 14 « Sauvegarde »).
import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { readSession } from "@/lib/session";
import { rightsOf } from "@/lib/permissions";
import { LOCKED_MESSAGE, tenantAccess } from "@/lib/services/subscription";

export const dynamic = "force-dynamic";

type Sheet = { name: string; rows: Record<string, unknown>[] };

function plain(v: unknown): unknown {
  if (v == null) return "";
  if (v instanceof Date) return v;
  if (typeof v === "object" && "toNumber" in (v as object)) return Number(v);
  if (typeof v === "object") return JSON.stringify(v);
  return v;
}

export async function GET() {
  const s = await readSession();
  if (!s) return NextResponse.json({ error: "Session expirée : reconnectez-vous." }, { status: 401 });
  if ((await tenantAccess(s.tid)).phase === "locked") return NextResponse.json({ error: LOCKED_MESSAGE }, { status: 403 });
  const user = await prisma.user.findUnique({ where: { id: s.uid }, include: { customRole: true } });
  if (!user?.active || !rightsOf(s.role, user.customRole?.permissions).has("data.export"))
    return NextResponse.json({ error: "Seul l'administrateur peut exporter toutes les données." }, { status: 403 });

  const t = { tenantId: s.tid };
  const [company, depots, users, categories, packagings, suppliers, articles, prices, priceHistory, types, customers, balances,
    sales, purchases, payments, returns, cashSessions, cashEntries, stock, rules, statements] = await Promise.all([
    prisma.company.findMany({ where: t }), prisma.depot.findMany({ where: t }),
    prisma.user.findMany({ where: t, select: { id: true, login: true, name: true, phone: true, role: true, depotId: true, allDepots: true, active: true, lastLoginAt: true, createdAt: true } }),
    prisma.category.findMany({ where: t }), prisma.packaging.findMany({ where: t }), prisma.supplier.findMany({ where: t }),
    prisma.article.findMany({ where: t }), prisma.articlePrice.findMany({ where: t }), prisma.priceHistory.findMany({ where: t }),
    prisma.customerType.findMany({ where: t }), prisma.customer.findMany({ where: t }), prisma.customerPackagingBalance.findMany({ where: t }),
    prisma.sale.findMany({ where: t, include: { lines: true, packaging: true } }),
    prisma.purchase.findMany({ where: t, include: { lines: true, packaging: true } }),
    prisma.payment.findMany({ where: t, include: { allocations: true } }),
    prisma.packagingReturn.findMany({ where: t, include: { lines: true } }),
    prisma.cashSession.findMany({ where: t }), prisma.cashEntry.findMany({ where: t }), prisma.stock.findMany({ where: t }),
    prisma.rebateRule.findMany({ where: t }), prisma.rebateStatement.findMany({ where: t }),
  ]);
  const strip = <T extends object>(rows: T[], omit: string[] = []) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k, v]) => !omit.includes(k) && !Array.isArray(v))));
  const sheets: Sheet[] = [
    { name: "Entreprise", rows: strip(company) }, { name: "Dépôts", rows: strip(depots) }, { name: "Utilisateurs", rows: strip(users) },
    { name: "Catégories", rows: strip(categories) }, { name: "Emballages", rows: strip(packagings) }, { name: "Fournisseurs", rows: strip(suppliers) },
    { name: "Articles", rows: strip(articles) }, { name: "Prix par type", rows: strip(prices) }, { name: "Historique des prix", rows: strip(priceHistory) },
    { name: "Types de clients", rows: strip(types) }, { name: "Clients", rows: strip(customers) }, { name: "Soldes emballages", rows: strip(balances) },
    { name: "Ventes", rows: strip(sales) }, { name: "Lignes de vente", rows: sales.flatMap((v) => v.lines.map((l) => ({ ...l }))) },
    { name: "Emballages des ventes", rows: sales.flatMap((v) => v.packaging.map((l) => ({ ...l }))) },
    { name: "Achats", rows: strip(purchases) }, { name: "Lignes d'achat", rows: purchases.flatMap((v) => v.lines.map((l) => ({ ...l }))) },
    { name: "Paiements", rows: strip(payments) }, { name: "Affectations", rows: payments.flatMap((p) => p.allocations.map((a) => ({ ...a }))) },
    { name: "Retours de vides", rows: strip(returns) }, { name: "Lignes de retour", rows: returns.flatMap((r) => r.lines.map((l) => ({ ...l }))) },
    { name: "Sessions de caisse", rows: strip(cashSessions) }, { name: "Mouvements de caisse", rows: strip(cashEntries) },
    { name: "Stock", rows: strip(stock) }, { name: "Règles de ristourne", rows: strip(rules) }, { name: "Relevés de ristourne", rows: strip(statements) },
  ];

  const wb = new ExcelJS.Workbook();
  wb.creator = "Distrium";
  wb.created = new Date();
  for (const sh of sheets) {
    const ws = wb.addWorksheet(sh.name.slice(0, 31));
    const keys = [...new Set(sh.rows.flatMap((r) => Object.keys(r)))];
    if (!keys.length) { ws.addRow(["Aucune donnée"]); continue; }
    ws.columns = keys.map((k) => ({ header: k, key: k, width: Math.min(40, Math.max(10, k.length + 2)) }));
    for (const r of sh.rows) ws.addRow(Object.fromEntries(keys.map((k) => [k, plain(r[k])])));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  }
  const buf = await wb.xlsx.writeBuffer();
  const total = sheets.reduce((n, x) => n + x.rows.length, 0);
  await prisma.auditLog.create({ data: { tenantId: s.tid, userId: s.uid, action: "export", entity: "Tenant", entityId: s.tid, after: { sheets: sheets.length, rows: total, bytes: buf.byteLength } } });

  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="distrium-${s.tcode}-${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
