import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { Active, DataTable, Filters, Flash, NewButton, PageHeader, Pill, listParams, one, type Column, type SP } from "@/components/ui/list";
import { PACKAGING_TYPES } from "./types";

export const metadata: Metadata = { title: "Emballages" };

export default async function PackagingsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("catalog", "catalog.read");
  const { q, sort, dir, page, skip, take } = listParams(sp, ["code", "name", "depositPrice"] as const, "code");
  const where: Prisma.PackagingWhereInput = {
    ...(q && { OR: [{ code: { contains: q } }, { name: { contains: q } }] }),
    ...(one(sp, "type") && { type: one(sp, "type") as Prisma.PackagingWhereInput["type"] }),
  };
  const [company, rows, total] = await Promise.all([
    ctx.db.company.findFirst({ select: { currency: true } }),
    ctx.db.packaging.findMany({ where, orderBy: { [sort]: dir }, skip, take, include: { _count: { select: { articles: true } } } }),
    ctx.db.packaging.count({ where }),
  ]);
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "name", label: "Nom", sort: "name", render: (p) => p.name },
    { key: "code", label: "Code", sort: "code", render: (p) => <span className="whitespace-nowrap font-mono text-[0.82rem] text-ink-2">{p.code}</span> },
    { key: "type", label: "Type", render: (p) => PACKAGING_TYPES[p.type] },
    { key: "dep", label: "Caution", align: "right", sort: "depositPrice", render: (p) => formatMoney(p.depositPrice, company?.currency) },
    { key: "ret", label: "Suivi client", render: (p) => p.returnable ? <Pill tone="info">Consigné</Pill> : <Pill>Non suivi</Pill> },
    { key: "art", label: "Articles", align: "right", render: (p) => p._count.articles },
    { key: "act", label: "Statut", render: (p) => <Active on={p.active} /> },
  ];
  return (
    <>
      <PageHeader title="Emballages" parent={{ label: "Catalogue" }} sub="Casiers, bouteilles et fûts consignés, avec leur prix de caution."
        actions={ctx.has("catalog.write") && <NewButton href="/catalogue/emballages/nouveau" label="Nouvel emballage" />} />
      <Flash sp={sp} />
      <Filters sp={sp} placeholder="Code ou nom" selects={[{ name: "type", label: "Type", options: Object.entries(PACKAGING_TYPES).map(([value, label]) => ({ value, label })) }]} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/catalogue/emballages" total={total} page={page} rowHref={(p) => `/catalogue/emballages/${p.id}`} empty="Aucun emballage." />
    </>
  );
}
