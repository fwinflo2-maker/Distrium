import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatQty } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { DataTable, Filters, PageHeader, listParams, one, periodRange, type Column, type SP } from "@/components/ui/list";

export const metadata: Metadata = { title: "Mouvements de stock" };

const TYPES: Record<string, string> = { purchase: "Réception", sale: "Vente", transfer: "Cession", inventory: "Inventaire", loss: "Perte", fridge: "Frigo", truck: "Camion" };
const HREF: Record<string, (id: string) => string> = { Sale: (id) => `/ventes/${id}`, Purchase: (id) => `/achats/${id}`, Inventory: (id) => `/stock/inventaires/${id}`, Loss: () => "/stock/pertes" };

export default async function StockMovesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("stock");
  const sc = await scope(ctx, sp);
  const { q, page, skip, take } = listParams(sp, ["createdAt"] as const, "createdAt", "desc");
  const { from, to } = periodRange(sp, sc.today);
  const art = q ? await ctx.db.article.findMany({ where: { OR: [{ name: { contains: q } }, { code: { contains: q } }] }, select: { id: true } }) : null;
  const where: Prisma.StockMovementWhereInput = {
    ...sc.depotWhere, ...(art && { articleId: { in: art.map((a) => a.id) } }), ...(one(sp, "type") && { type: one(sp, "type") }),
    ...((from || to) && { createdAt: { ...(from && { gte: new Date(from.getTime() - 3600_000) }), ...(to && { lt: new Date(to.getTime() - 3600_000) }) } }),
  };
  const [rows, total] = await Promise.all([ctx.db.stockMovement.findMany({ where, orderBy: { createdAt: "desc" }, skip, take }), ctx.db.stockMovement.count({ where })]);
  const [articles, users] = await Promise.all([
    ctx.db.article.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.articleId))] } }, select: { id: true, name: true, code: true } }),
    ctx.db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId).filter(Boolean) as string[])] } }, select: { id: true, name: true } }),
  ]);
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "at", label: "Date", render: (r) => <span className="num whitespace-nowrap">{r.createdAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Brazzaville" })}</span> },
    { key: "art", label: "Article", render: (r) => { const a = articles.find((x) => x.id === r.articleId); return <span>{a?.name} <span className="text-ink-3">{a?.code}</span></span>; } },
    ...(sc.filter ? [] : [{ key: "depot", label: "Dépôt", render: (r: Row) => sc.depotName(r.depotId) } as Column<Row>]),
    { key: "type", label: "Type", render: (r) => <span>{TYPES[r.type] ?? r.type}{r.location === "fridge" && <span className="text-ink-3"> · frigo</span>}</span> },
    { key: "qty", label: "Quantité", align: "right", render: (r) => <span className={`font-medium ${Number(r.quantity) < 0 ? "text-danger" : "text-success"}`}>{Number(r.quantity) > 0 ? "+" : ""}{formatQty(r.quantity, 3)}</span> },
    { key: "src", label: "Document", render: (r) => HREF[r.sourceType] ? <Link href={HREF[r.sourceType](r.sourceId)} className="text-brand hover:underline">Ouvrir</Link> : <span className="text-ink-3">—</span> },
    { key: "user", label: "Utilisateur", render: (r) => users.find((u) => u.id === r.userId)?.name ?? "—" },
  ];
  return (
    <>
      <PageHeader title="Mouvements de stock" parent={{ label: "Stock" }} />
      <Filters sp={sp} period placeholder="Article ou code" selects={[
        ...(sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]),
        { name: "type", label: "Type", options: Object.entries(TYPES).map(([value, label]) => ({ value, label })) },
      ]} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/stock/mouvements" total={total} page={page} exportName="mouvements-stock" empty="Aucun mouvement sur cette période." />
    </>
  );
}
