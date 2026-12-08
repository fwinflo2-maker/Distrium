import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatMoney, formatQty } from "@/lib/money";
import { Active, DataTable, Filters, Flash, NewButton, PageHeader, listParams, one, type Column, type SP } from "@/components/ui/list";

export const metadata: Metadata = { title: "Fournisseurs" };

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("catalog", "suppliers.read");
  const { q, sort, dir, page, skip, take } = listParams(sp, ["code", "name", "paymentDays"] as const, "name");
  const where: Prisma.SupplierWhereInput = {
    ...(q && { OR: [{ code: { contains: q } }, { name: { contains: q } }, { phone: { contains: q } }] }),
    ...(one(sp, "statut") && { active: one(sp, "statut") === "actif" }),
  };
  const [company, rows, total] = await Promise.all([
    ctx.db.company.findFirst({ select: { currency: true } }),
    ctx.db.supplier.findMany({ where, orderBy: { [sort]: dir }, skip, take, include: { _count: { select: { articles: true } } } }),
    ctx.db.supplier.count({ where }),
  ]);
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "name", label: "Nom", sort: "name", render: (s) => s.name },
    { key: "code", label: "Code", sort: "code", render: (s) => <span className="whitespace-nowrap font-mono text-[0.82rem] text-ink-2">{s.code}</span> },
    { key: "phone", label: "Téléphone", render: (s) => s.phone ?? "—" },
    { key: "days", label: "Délai de paiement", align: "right", sort: "paymentDays", render: (s) => (s.paymentDays ? `${s.paymentDays} j` : "Comptant") },
    { key: "min", label: "Commande minimale", align: "right", render: (s) => (Number(s.minOrderQty) ? `${formatQty(s.minOrderQty)} casiers` : "—") },
    { key: "fee", label: "Chargement / casier", align: "right", render: (s) => (Number(s.loadingFee) ? formatMoney(s.loadingFee, company?.currency) : "—") },
    { key: "art", label: "Articles", align: "right", render: (s) => s._count.articles },
    { key: "act", label: "Statut", render: (s) => <Active on={s.active} /> },
  ];
  return (
    <>
      <PageHeader title="Fournisseurs" parent={{ label: "Catalogue" }} sub="Brasseurs et grossistes qui vous livrent."
        actions={ctx.has("suppliers.write") && <NewButton href="/catalogue/fournisseurs/nouveau" label="Nouveau fournisseur" />} />
      <Flash sp={sp} />
      <Filters sp={sp} placeholder="Nom, code ou téléphone" selects={[{ name: "statut", label: "Statut", options: [{ value: "actif", label: "Actifs" }, { value: "inactif", label: "Inactifs" }] }]} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/catalogue/fournisseurs" total={total} page={page} rowHref={(s) => `/catalogue/fournisseurs/${s.id}`} empty="Aucun fournisseur." />
    </>
  );
}
