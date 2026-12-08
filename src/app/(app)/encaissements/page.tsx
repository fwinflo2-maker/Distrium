import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/flows";
import { scope } from "@/lib/services/scope";
import { DataTable, DocStatus, Filters, Flash, NewButton, PageHeader, Totals, dateWhere, listParams, one, type Column, type SP } from "@/components/ui/list";

export const metadata: Metadata = { title: "Encaissements" };
const SORTS = ["date", "number", "amount"] as const;

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("payments");
  const sc = await scope(ctx, sp);
  const { q, sort, dir, page, skip, take } = listParams(sp, SORTS, "date", "desc");
  const where: Prisma.PaymentWhereInput = {
    ...sc.depotWhere, ...dateWhere(sp, sc.today),
    ...(ctx.has("customers.own") && { customer: { salesRepId: ctx.s.uid } }),
    ...(q && { OR: [{ number: { contains: q } }, { reference: { contains: q } }, { customer: { name: { contains: q } } }] }),
    ...(one(sp, "mode") && { mode: one(sp, "mode") }),
    ...(one(sp, "statut") && { status: one(sp, "statut") === "CANCELLED" ? "CANCELLED" : "VALIDATED" }),
    ...(one(sp, "utilisateur") && { createdById: one(sp, "utilisateur") }),
  };
  const [rows, total, sum, users] = await Promise.all([
    ctx.db.payment.findMany({ where, orderBy: [{ [sort]: dir }, { createdAt: "desc" }], skip, take, include: { customer: { select: { name: true, code: true } } } }),
    ctx.db.payment.count({ where }),
    ctx.db.payment.aggregate({ where: { ...where, status: "VALIDATED" }, _sum: { amount: true } }),
    ctx.db.user.findMany({ where: { role: { in: ["ADMIN", "MANAGER", "CASHIER", "DRIVER"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "number", label: "N°", sort: "number", render: (r) => <span className="whitespace-nowrap font-mono text-[0.82rem]">{r.number}</span> },
    { key: "date", label: "Date", sort: "date", render: (r) => <span className="num">{formatDate(r.date)}</span> },
    { key: "c", label: "Client", render: (r) => <span>{r.customer.name} <span className="text-ink-3">{r.customer.code}</span></span> },
    { key: "mode", label: "Mode", render: (r) => <span>{PAYMENT_MODES[r.mode] ?? r.mode}{r.reference && <span className="text-ink-3"> · {r.reference}</span>}</span> },
    { key: "amount", label: "Montant", align: "right", sort: "amount", render: (r) => formatMoney(r.amount, sc.currency) },
    { key: "s", label: "Statut", render: (r) => <DocStatus status={r.status} /> },
  ];
  return (
    <>
      <PageHeader title="Liste des paiements" parent={{ label: "Encaissements" }} actions={ctx.has("payments.create") && <NewButton href="/encaissements/nouveau" label="Nouveau paiement" />} />
      <Flash sp={sp} />
      <Filters sp={sp} period placeholder="N°, référence ou client" selects={[
        ...(sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]),
        { name: "mode", label: "Mode", options: Object.entries(PAYMENT_MODES).map(([value, label]) => ({ value, label })) },
        { name: "statut", label: "Statut", options: [{ value: "VALIDATED", label: "Validés" }, { value: "CANCELLED", label: "Annulés" }] },
        { name: "utilisateur", label: "Utilisateur", options: users.map((u) => ({ value: u.id, label: u.name })) },
      ]} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/encaissements" total={total} page={page} rowHref={(r) => `/encaissements/${r.id}`} exportName="paiements"
        empty="Aucun paiement sur cette période." foot={<Totals span={4} cells={[formatMoney(sum._sum.amount ?? 0, sc.currency), ""]} />} />
    </>
  );
}
