import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { DataTable, Filters, Flash, NewButton, PageHeader, Pill, listParams, one, type Column, type SP } from "@/components/ui/list";
import { outstanding } from "./data";
import { STATUS_PILL } from "./status";

export const metadata: Metadata = { title: "Clients" };


export default async function CustomersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("customers", "customers.read");
  const { q, sort, dir, page, skip, take } = listParams(sp, ["name", "code", "creditLimit", "createdAt"] as const, "name");
  const own = ctx.has("customers.own");
  const where: Prisma.CustomerWhereInput = {
    ...(own && { salesRepId: ctx.s.uid }),
    ...(q && { OR: [{ name: { contains: q } }, { code: { contains: q } }, { phone: { contains: q } }, { district: { contains: q } }] }),
    ...(one(sp, "type") && { customerTypeId: one(sp, "type") }),
    ...(one(sp, "statut") && { status: one(sp, "statut") as Prisma.CustomerWhereInput["status"] }),
    ...(one(sp, "commercial") && { salesRepId: one(sp, "commercial") }),
  };
  const [company, rows, total, types, reps, pending] = await Promise.all([
    ctx.db.company.findFirst({ select: { currency: true } }),
    ctx.db.customer.findMany({ where, orderBy: [{ isWalkIn: "desc" }, { [sort]: dir }], skip, take }),
    ctx.db.customer.count({ where }),
    ctx.db.customerType.findMany({ orderBy: { name: "asc" } }),
    ctx.db.user.findMany({ where: { role: "SALES" }, orderBy: { name: "asc" } }),
    ctx.has("customers.write") ? ctx.db.customer.count({ where: { status: "PENDING" } }) : 0,
  ]);
  const due = await outstanding(ctx, rows.map((r) => r.id));
  const cur = company?.currency ?? "XAF";
  const typeName = new Map(types.map((t) => [t.id, t.name]));
  const repName = new Map(reps.map((u) => [u.id, u.name]));
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "name", label: "Client", sort: "name", render: (c) => c.name },
    { key: "code", label: "Code", sort: "code", render: (c) => <span className="whitespace-nowrap font-mono text-[0.82rem] text-ink-2">{c.code}</span> },
    { key: "type", label: "Type", render: (c) => typeName.get(c.customerTypeId) ?? "—" },
    { key: "phone", label: "Téléphone", render: (c) => <span className="whitespace-nowrap">{c.phone}</span> },
    { key: "where", label: "Quartier", render: (c) => [c.district, c.city].filter(Boolean).join(", ") || "—" },
    ...(!own ? [{ key: "rep", label: "Commercial", render: (c: Row) => (c.salesRepId ? repName.get(c.salesRepId) ?? "—" : "—") } as Column<Row>] : []),
    { key: "due", label: "Encours", align: "right", render: (c) => {
      const d = due.get(c.id) ?? 0;
      const over = Number(c.creditLimit) > 0 ? d > Number(c.creditLimit) : d > 0;
      return d > 0 ? <span className={over ? "font-medium text-danger" : ""}>{formatMoney(d, cur)}</span> : <span className="text-ink-3">—</span>;
    } },
    { key: "limit", label: "Plafond", align: "right", sort: "creditLimit", render: (c) => (Number(c.creditLimit) ? formatMoney(c.creditLimit, cur) : <span className="text-ink-3">Comptant</span>) },
    { key: "st", label: "Statut", render: (c) => (c.isWalkIn ? <Pill tone="info">De passage</Pill> : STATUS_PILL[c.status]) },
  ];
  return (
    <>
      <PageHeader title={own ? "Mes clients" : "Clients"} parent={{ label: "Clients" }}
        sub={pending > 0 ? <a href="?statut=PENDING" className="text-warning underline-offset-4 hover:underline">{pending} client{pending > 1 ? "s" : ""} en attente de validation</a> : undefined}
        actions={ctx.has("customers.create") && <NewButton href="/clients/nouveau" label="Nouveau client" />} />
      <Flash sp={sp} />
      <Filters sp={sp} placeholder="Nom, code, téléphone ou quartier" selects={[
        { name: "type", label: "Type", options: types.map((t) => ({ value: t.id, label: t.name })) },
        { name: "statut", label: "Statut", options: [{ value: "ACTIVE", label: "Actifs" }, { value: "PENDING", label: "À valider" }, { value: "BLOCKED", label: "Bloqués" }] },
        ...(!own ? [{ name: "commercial", label: "Commercial", options: reps.map((u) => ({ value: u.id, label: u.name })) }] : []),
      ]} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/clients" total={total} page={page} rowHref={(c) => `/clients/${c.id}`}
        empty={q ? "Aucun client ne correspond à cette recherche." : "Aucun client pour l'instant."} />
    </>
  );
}
