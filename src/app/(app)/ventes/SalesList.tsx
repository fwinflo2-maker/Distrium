import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { DataTable, DocStatus, Filters, Flash, NewButton, PageHeader, Totals, dateWhere, listParams, one, type Column, type SP } from "@/components/ui/list";

const SORTS = ["date", "number", "totalTTC", "totalDue"] as const;

/** Liste des ventes ; réutilisée pour les commandes en attente et les cessions sortantes. */
export async function SalesList({ sp, variant }: { sp: SP; variant: "all" | "orders" | "transfers" }) {
  const ctx = await pageCtx("sales");
  const sc = await scope(ctx, sp);
  const { q, sort, dir, page, skip, take } = listParams(sp, SORTS, "date", "desc");
  const own = ctx.has("customers.own");
  const where: Prisma.SaleWhereInput = {
    ...sc.depotWhere, ...dateWhere(sp, sc.today),
    ...(variant === "orders" ? { isOrder: true, status: "DRAFT" } : variant === "transfers" ? { kind: "TRANSFER_OUT" } : { kind: { not: "TRANSFER_OUT" } }),
    ...(own && { customer: { salesRepId: ctx.s.uid } }),
    ...(q && { OR: [{ number: { contains: q } }, { customer: { name: { contains: q } } }, { customer: { code: { contains: q } } }] }),
    ...(one(sp, "statut") === "DRAFT" || one(sp, "statut") === "VALIDATED" || one(sp, "statut") === "CANCELLED" ? { status: one(sp, "statut") as "DRAFT" } : {}),
    ...(["UNPAID", "PARTIAL", "PAID"].includes(one(sp, "paiement")) && { status: "VALIDATED", paymentStatus: one(sp, "paiement") as "PAID" }),
    ...(one(sp, "vendeur") && { createdById: one(sp, "vendeur") }),
    ...(one(sp, "commande") && { orderStatus: one(sp, "commande") as "TO_PREPARE" }),
  };
  const [rows, total, sums, users] = await Promise.all([
    ctx.db.sale.findMany({ where, orderBy: [{ [sort]: dir }, { createdAt: "desc" }], skip, take, include: { customer: { select: { name: true, code: true } } } }),
    ctx.db.sale.count({ where }),
    ctx.db.sale.aggregate({ where: { ...where, status: { not: "CANCELLED" } }, _sum: { totalTTC: true, totalDue: true, paid: true } }),
    ctx.db.user.findMany({ where: { role: { in: ["ADMIN", "MANAGER", "CASHIER", "SALES"] } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const cur = sc.currency;
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "number", label: "N°", sort: "number", render: (r) => <span className="whitespace-nowrap font-mono text-[0.82rem]">{r.number ?? (r.isOrder ? "Commande" : "Brouillon")}</span> },
    { key: "date", label: "Date", sort: "date", render: (r) => <span className="num whitespace-nowrap">{formatDate(r.date)}</span> },
    { key: "cust", label: variant === "transfers" ? "Destination" : "Client", render: (r) => variant === "transfers" ? sc.depotName(r.targetDepotId ?? "") : <span>{r.customer.name} <span className="text-ink-3">{r.customer.code}</span></span> },
    ...(sc.filter ? [] : [{ key: "depot", label: "Dépôt", render: (r: Row) => sc.depotName(r.depotId) } as Column<Row>]),
    { key: "ttc", label: "Total TTC", align: "right", sort: "totalTTC", render: (r) => formatMoney(r.totalTTC, cur) },
    ...(variant === "transfers" ? [] : [
      { key: "due", label: "Net à payer", align: "right", sort: "totalDue", render: (r: Row) => formatMoney(r.totalDue, cur) } as Column<Row>,
      { key: "rest", label: "Reste dû", align: "right", render: (r: Row) => r.status === "VALIDATED" && Number(r.totalDue) - Number(r.paid) > 0 ? <span className="font-medium text-warning">{formatMoney(Number(r.totalDue) - Number(r.paid), cur)}</span> : <span className="text-ink-3">—</span> } as Column<Row>,
    ]),
    { key: "status", label: "Statut", render: (r) => variant === "orders" ? <span className="pill bg-info-soft text-info">{r.orderStatus === "PREPARED" ? "Préparée" : "À préparer"}</span> : <DocStatus status={r.status} payment={variant === "transfers" ? null : r.paymentStatus} /> },
  ];
  const title = { all: "Liste des ventes", orders: "Commandes en attente", transfers: "Cessions sortantes" }[variant];
  const newHref = variant === "transfers" ? "/ventes/nouvelle?type=cession" : "/ventes/nouvelle";
  return (
    <>
      <PageHeader title={title} parent={{ label: "Ventes" }} actions={ctx.has("sales.create") && <>
        {variant === "all" && ctx.has("sales.validate") && <Link href="/ventes/comptoir" className="btn btn-secondary">Comptoir</Link>}
        <NewButton href={newHref} label={variant === "transfers" ? "Nouvelle cession" : variant === "orders" ? "Nouvelle commande" : "Nouvelle vente"} />
      </>} />
      <Flash sp={sp} />
      <Filters sp={sp} period placeholder="N° de vente, client ou code client" selects={[
        ...(sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]),
        ...(variant === "orders" ? [{ name: "commande", label: "Préparation", options: [{ value: "TO_PREPARE", label: "À préparer" }, { value: "PREPARED", label: "Préparées" }] }]
          : [{ name: "statut", label: "Statut", options: [{ value: "DRAFT", label: "Brouillons" }, { value: "VALIDATED", label: "Validées" }, { value: "CANCELLED", label: "Annulées" }] }]),
        ...(variant === "all" ? [{ name: "paiement", label: "Paiement", options: [{ value: "UNPAID", label: "Impayées" }, { value: "PARTIAL", label: "Partielles" }, { value: "PAID", label: "Payées" }] }] : []),
        ...(own ? [] : [{ name: "vendeur", label: "Utilisateur", options: users.map((u) => ({ value: u.id, label: u.name })) }]),
      ]} />
      <DataTable rows={rows} columns={columns} sp={sp} base={{ all: "/ventes", orders: "/ventes/commandes", transfers: "/ventes/cessions" }[variant]} total={total} page={page} exportName={title.toLowerCase().replace(/ /g, "-")}
        rowHref={(r) => `/ventes/${r.id}`} rowClass={(r) => (r.status === "CANCELLED" ? "text-ink-3" : "")}
        empty={variant === "orders" ? "Aucune commande en attente." : "Aucune vente sur cette période. Créez-en une avec « Nouvelle vente » ou la touche F2."}
        foot={<Totals span={columns.length - (variant === "transfers" ? 2 : 4)} cells={variant === "transfers" ? [formatMoney(sums._sum.totalTTC ?? 0, cur), ""] : [formatMoney(sums._sum.totalTTC ?? 0, cur), formatMoney(sums._sum.totalDue ?? 0, cur), formatMoney(Number(sums._sum.totalDue ?? 0) - Number(sums._sum.paid ?? 0), cur), ""]} />} />
    </>
  );
}

