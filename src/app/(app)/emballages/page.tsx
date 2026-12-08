import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { DataTable, DocStatus, Filters, Flash, NewButton, PageHeader, dateWhere, listParams, type Column, type SP } from "@/components/ui/list";

export const metadata: Metadata = { title: "Retours de vides" };
const MODES: Record<string, string> = { cash: "Espèces", debt: "Déduit de la dette", credit: "Avoir", none: "—" };

export default async function ReturnsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("packaging");
  const sc = await scope(ctx, sp);
  const { q, sort, dir, page, skip, take } = listParams(sp, ["date", "number"] as const, "date", "desc");
  const where: Prisma.PackagingReturnWhereInput = { ...sc.depotWhere, ...dateWhere(sp, sc.today), ...(q && { OR: [{ number: { contains: q } }] }) };
  const [rows, total] = await Promise.all([
    ctx.db.packagingReturn.findMany({ where, orderBy: [{ [sort]: dir }, { createdAt: "desc" }], skip, take, include: { lines: true } }),
    ctx.db.packagingReturn.count({ where }),
  ]);
  const customers = await ctx.db.customer.findMany({ where: { id: { in: rows.map((r) => r.customerId) } }, select: { id: true, name: true, code: true } });
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "number", label: "N°", sort: "number", render: (r) => <span className="font-mono text-[0.82rem]">{r.number}</span> },
    { key: "date", label: "Date", sort: "date", render: (r) => <span className="num">{formatDate(r.date)}</span> },
    { key: "cust", label: "Client", render: (r) => { const c = customers.find((x) => x.id === r.customerId); return <span>{c?.name} <span className="text-ink-3">{c?.code}</span></span>; } },
    ...(sc.filter ? [] : [{ key: "depot", label: "Dépôt", render: (r: Row) => sc.depotName(r.depotId) } as Column<Row>]),
    { key: "good", label: "Bon état", align: "right", render: (r) => formatQty(r.lines.reduce((s, l) => s + Number(l.goodQty), 0)) },
    { key: "broken", label: "Cassés", align: "right", render: (r) => formatQty(r.lines.reduce((s, l) => s + Number(l.brokenQty), 0)) },
    { key: "refund", label: "Caution rendue", align: "right", render: (r) => Number(r.refundAmount) ? <span>{formatMoney(r.refundAmount, sc.currency)} <span className="text-ink-3">· {MODES[r.refundMode]}</span></span> : <span className="text-ink-3">—</span> },
    { key: "status", label: "Statut", render: (r) => <DocStatus status={r.status} /> },
  ];
  return (
    <>
      <PageHeader title="Retours de vides" parent={{ label: "Emballages" }} actions={ctx.has("packaging.return") && <NewButton href="/emballages/retour" label="Nouveau retour" />} />
      <Flash sp={sp} />
      <Filters sp={sp} period placeholder="N° de retour" selects={sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/emballages" total={total} page={page} exportName="retours-de-vides"
        rowHref={(r) => `/emballages/retour/${r.id}`} rowClass={(r) => (r.status === "CANCELLED" ? "text-ink-3" : "")} empty="Aucun retour de vides sur cette période." />
    </>
  );
}
