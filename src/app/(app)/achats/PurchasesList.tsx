import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { DataTable, DocStatus, Filters, Flash, NewButton, PageHeader, Totals, dateWhere, listParams, one, type Column, type SP } from "@/components/ui/list";

const SORTS = ["date", "number", "totalDue"] as const;

/** Liste des achats ; variante « cessions entrantes » (réceptions créées par une cession d'un autre dépôt). */
export async function PurchasesList({ sp, variant }: { sp: SP; variant: "all" | "transfers" }) {
  const ctx = await pageCtx("purchases");
  const sc = await scope(ctx, sp);
  const { q, sort, dir, page, skip, take } = listParams(sp, SORTS, "date", "desc");
  const st = one(sp, "statut"), pay = one(sp, "paiement");
  const where: Prisma.PurchaseWhereInput = {
    ...sc.depotWhere, ...dateWhere(sp, sc.today),
    ...(variant === "transfers" && { sourceSaleId: { not: null } }),
    ...(q && { OR: [{ number: { contains: q } }, { deliveryNoteRef: { contains: q } }, { invoiceRef: { contains: q } }, { supplier: { name: { contains: q } } }] }),
    ...(["DRAFT", "VALIDATED", "CANCELLED"].includes(st) && { status: st as "DRAFT" }),
    ...(one(sp, "fournisseur") && { supplierId: one(sp, "fournisseur") }),
  };
  const all = await ctx.db.purchase.findMany({ where, select: { id: true, totalDue: true, paid: true, status: true, dueDate: true } });
  const unpaidIds = all.filter((p) => p.status === "VALIDATED" && Number(p.totalDue) - Number(p.paid) > 0.005).map((p) => p.id);
  const lateIds = all.filter((p) => unpaidIds.includes(p.id) && p.dueDate && p.dueDate < sc.today).map((p) => p.id);
  const fw: Prisma.PurchaseWhereInput = pay === "unpaid" ? { ...where, id: { in: unpaidIds } } : pay === "late" ? { ...where, id: { in: lateIds } } : where;
  const [rows, total, sums, suppliers] = await Promise.all([
    ctx.db.purchase.findMany({ where: fw, orderBy: [{ [sort]: dir }, { createdAt: "desc" }], skip, take, include: { supplier: { select: { name: true } } } }),
    ctx.db.purchase.count({ where: fw }),
    ctx.db.purchase.aggregate({ where: { ...fw, status: { not: "CANCELLED" } }, _sum: { totalDue: true, paid: true } }),
    ctx.db.supplier.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const cur = sc.currency;
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "number", label: "N°", sort: "number", render: (r) => <span className="whitespace-nowrap font-mono text-[0.82rem]">{r.number ?? "Brouillon"}</span> },
    { key: "date", label: "Date", sort: "date", render: (r) => <span className="num whitespace-nowrap">{formatDate(r.date)}</span> },
    { key: "sup", label: variant === "transfers" ? "Origine" : "Fournisseur", render: (r) => r.supplier.name },
    ...(sc.filter ? [] : [{ key: "depot", label: "Dépôt", render: (r: Row) => sc.depotName(r.depotId) } as Column<Row>]),
    { key: "bl", label: "Bon de livraison", render: (r) => r.deliveryNoteRef ?? <span className="text-ink-3">—</span> },
    { key: "due", label: "Montant", align: "right", sort: "totalDue", render: (r) => formatMoney(r.totalDue, cur) },
    { key: "rest", label: "Reste à payer", align: "right", render: (r) => { const rest = Number(r.totalDue) - Number(r.paid); return r.status === "VALIDATED" && rest > 0.005 ? <span className={`font-medium ${r.dueDate && r.dueDate < sc.today ? "text-danger" : "text-warning"}`}>{formatMoney(rest, cur)}</span> : <span className="text-ink-3">—</span>; } },
    { key: "status", label: "Statut", render: (r) => <DocStatus status={r.status} /> },
  ];
  const title = variant === "transfers" ? "Cessions entrantes" : "Liste des achats";
  return (
    <>
      <PageHeader title={title} parent={{ label: "Achats" }} actions={variant === "all" && ctx.has("purchases.create") && <NewButton href="/achats/nouveau" label="Nouvelle réception" />} />
      <Flash sp={sp} />
      {variant === "transfers" && <p className="mb-4 max-w-3xl text-[0.92rem] text-ink-2">Chaque cession sortante d&apos;un autre dépôt crée ici une réception en brouillon. Vérifiez les quantités reçues puis validez pour entrer la marchandise en stock.</p>}
      <Filters sp={sp} period placeholder="N°, bon de livraison, facture ou fournisseur" selects={[
        ...(sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]),
        { name: "statut", label: "Statut", options: [{ value: "DRAFT", label: "Brouillons" }, { value: "VALIDATED", label: "Validés" }, { value: "CANCELLED", label: "Annulés" }] },
        ...(variant === "all" ? [
          { name: "fournisseur", label: "Fournisseur", options: suppliers.map((s) => ({ value: s.id, label: s.name })) },
          { name: "paiement", label: "Règlement", options: [{ value: "unpaid", label: "Non soldés" }, { value: "late", label: "Échus" }] },
        ] : []),
      ]} />
      <DataTable rows={rows} columns={columns} sp={sp} base={variant === "transfers" ? "/achats/cessions" : "/achats"} total={total} page={page} exportName={variant === "transfers" ? "cessions-entrantes" : "achats"}
        rowHref={(r) => `/achats/${r.id}`} rowClass={(r) => (r.status === "CANCELLED" ? "text-ink-3" : "")}
        empty={variant === "transfers" ? "Aucune cession entrante sur cette période." : "Aucun achat sur cette période. Enregistrez une réception avec « Nouvelle réception »."}
        foot={<Totals span={columns.length - 3} cells={[formatMoney(sums._sum.totalDue ?? 0, cur), formatMoney(Number(sums._sum.totalDue ?? 0) - Number(sums._sum.paid ?? 0), cur), ""]} />} />
    </>
  );
}
