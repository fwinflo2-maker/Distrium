import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatMoney, formatQty } from "@/lib/money";
import { Active, DataTable, Filters, Flash, NewButton, PageHeader, listParams, one, type Column, type SP } from "@/components/ui/list";

export const metadata: Metadata = { title: "Articles" };

const SORTS = ["code", "name", "wholesalePrice", "purchasePrice"] as const;

export default async function ArticlesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("catalog", "catalog.read");
  const { q, sort, dir, page, skip, take } = listParams(sp, SORTS, "name");
  const costs = ctx.has("costs.read"), prices = ctx.has("prices.read");

  const where: Prisma.ArticleWhereInput = {
    ...(q && { OR: [{ code: { contains: q } }, { name: { contains: q } }, { barcode: { contains: q } }, { brand: { contains: q } }] }),
    ...(one(sp, "categorie") && { categoryId: one(sp, "categorie") }),
    ...(one(sp, "fournisseur") && { supplierId: one(sp, "fournisseur") }),
    ...(one(sp, "statut") && { active: one(sp, "statut") === "actif" }),
  };
  const orderBy = sort === "purchasePrice" && !costs ? { name: dir } : { [sort]: dir };
  const [company, rows, total, cats, sups] = await Promise.all([
    ctx.db.company.findFirst({ select: { currency: true } }),
    ctx.db.article.findMany({ where, orderBy, skip, take, include: { category: true, supplier: true, packaging: true, stocks: { select: { quantity: true } } } }),
    ctx.db.article.count({ where }),
    ctx.db.category.findMany({ orderBy: { name: "asc" } }),
    ctx.db.supplier.findMany({ orderBy: { name: "asc" } }),
  ]);
  const cur = company?.currency ?? "XAF";
  type Row = (typeof rows)[number];

  const columns: Column<Row>[] = [
    { key: "name", label: "Désignation", sort: "name", render: (a) => <span>{a.name}{a.format && <span className="ml-1.5 font-normal text-ink-3">{a.format}</span>}</span> },
    { key: "code", label: "Code", sort: "code", render: (a) => <span className="whitespace-nowrap font-mono text-[0.82rem] text-ink-2">{a.code}</span> },
    { key: "cat", label: "Catégorie", render: (a) => a.category.name },
    { key: "sup", label: "Fournisseur", render: (a) => a.supplier.name },
    ...(costs ? [{ key: "pa", label: "Prix d'achat", align: "right", sort: "purchasePrice", render: (a: Row) => formatMoney(a.purchasePrice, cur) } as Column<Row>] : []),
    ...(prices ? [{ key: "pg", label: "Prix de gros", align: "right", sort: "wholesalePrice", render: (a: Row) => formatMoney(a.wholesalePrice, cur) } as Column<Row>] : []),
    { key: "stock", label: "Stock (casiers)", align: "right", render: (a) => {
      const q = a.stocks.reduce((s, x) => s + Number(x.quantity), 0);
      return <span className={q <= 0 ? "font-medium text-danger" : q <= Number(a.alertThreshold) ? "font-medium text-warning" : ""}>{formatQty(q)}</span>;
    } },
    { key: "active", label: "Statut", render: (a) => <Active on={a.active} /> },
  ];

  return (
    <>
      <PageHeader title="Articles" parent={{ label: "Catalogue" }} actions={ctx.has("catalog.write") && <NewButton href="/catalogue/articles/nouveau" label="Nouvel article" />} />
      <Flash sp={sp} />
      <Filters sp={sp} placeholder="Désignation, code, code-barres ou marque" selects={[
        { name: "categorie", label: "Catégorie", options: cats.map((c) => ({ value: c.id, label: c.name })) },
        { name: "fournisseur", label: "Fournisseur", options: sups.map((s) => ({ value: s.id, label: s.name })) },
        { name: "statut", label: "Statut", options: [{ value: "actif", label: "Actifs" }, { value: "inactif", label: "Inactifs" }] },
      ]} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/catalogue" total={total} page={page} rowHref={(a) => `/catalogue/articles/${a.id}`}
        empty={q || one(sp, "categorie") ? "Aucun article ne correspond à ces filtres." : "Aucun article pour l'instant. Créez le premier pour commencer à vendre."} />
    </>
  );
}
