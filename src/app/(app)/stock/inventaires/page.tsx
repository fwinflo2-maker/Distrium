import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { formatDate } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { DataTable, DocStatus, Filters, Flash, PageHeader, dateWhere, listParams, type Column, type SP } from "@/components/ui/list";
import { NewInventoryForm } from "../StockForms";

export const metadata: Metadata = { title: "Inventaires" };

export default async function InventoriesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("stock");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home ?? "";
  const { page, skip, take } = listParams(sp, ["date"] as const, "date", "desc");
  const where = { ...sc.depotWhere, ...dateWhere(sp, sc.today) };
  const [rows, total, categories] = await Promise.all([
    ctx.db.inventory.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip, take, include: { lines: { select: { counted: true, theoretical: true } } } }),
    ctx.db.inventory.count({ where }),
    ctx.db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "n", label: "N°", render: (r) => <span className="font-mono text-[0.82rem]">{r.number ?? "En cours"}</span> },
    { key: "d", label: "Date", render: (r) => <span className="num">{formatDate(r.date)}</span> },
    ...(sc.filter ? [] : [{ key: "depot", label: "Dépôt", render: (r: Row) => sc.depotName(r.depotId) } as Column<Row>]),
    { key: "t", label: "Objet", render: (r) => `${r.target === "packaging" ? "Emballages vides" : "Articles"}${r.categoryId ? ` · ${categories.find((c) => c.id === r.categoryId)?.name ?? ""}` : ""}` },
    { key: "c", label: "Comptés", align: "right", render: (r) => `${r.lines.filter((l) => l.counted != null).length} / ${r.lines.length}` },
    { key: "g", label: "Lignes en écart", align: "right", render: (r) => r.lines.filter((l) => l.counted != null && Number(l.counted) !== Number(l.theoretical)).length },
    { key: "s", label: "Statut", render: (r) => <DocStatus status={r.status} /> },
  ];
  return (
    <>
      <PageHeader title="Inventaires" parent={{ label: "Stock" }} />
      <Flash sp={sp} />
      {ctx.has("stock.adjust") && depotId && (
        <section className="panel mb-6 p-5"><h2 className="mb-3 font-semibold">Ouvrir un inventaire <span className="font-normal text-ink-3">· {sc.depotName(depotId)}</span></h2><NewInventoryForm depotId={depotId} categories={categories} /></section>
      )}
      <Filters sp={sp} period selects={sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/stock/inventaires" total={total} page={page} rowHref={(r) => `/stock/inventaires/${r.id}`} empty="Aucun inventaire sur cette période." />
    </>
  );
}
