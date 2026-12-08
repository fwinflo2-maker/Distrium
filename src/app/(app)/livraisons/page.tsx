import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { formatDate } from "@/lib/money";
import { STOP_STATUS, TOUR_STATUS } from "@/lib/deliveries";
import { scope } from "@/lib/services/scope";
import { DataTable, Flash, NewButton, PageHeader, Pill, one, type Column, type SP } from "@/components/ui/list";

export const metadata: Metadata = { title: "Tournées" };

export default async function ToursPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("deliveries");
  const sc = await scope(ctx, sp);
  const page = Math.max(1, Number(one(sp, "page")) || 1);
  const where = { ...sc.depotWhere, ...(ctx.s.role === "DRIVER" && { driverId: ctx.s.uid }) };
  const [rows, total, users, vehicles] = await Promise.all([
    ctx.db.tour.findMany({ where, include: { stops: true }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip: (page - 1) * 50, take: 50 }),
    ctx.db.tour.count({ where }),
    ctx.db.user.findMany({ select: { id: true, name: true } }),
    ctx.db.vehicle.findMany(),
  ]);
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "n", label: "N°", render: (r) => <span className="font-mono text-[0.82rem]">{r.number}</span> },
    { key: "d", label: "Date", render: (r) => formatDate(r.date) },
    { key: "v", label: "Véhicule", render: (r) => vehicles.find((v) => v.id === r.vehicleId)?.plate ?? "—" },
    { key: "l", label: "Livreur", render: (r) => users.find((u) => u.id === r.driverId)?.name ?? "—" },
    { key: "a", label: "Arrêts", align: "right", render: (r) => `${r.stops.filter((s) => s.status !== "pending").length} / ${r.stops.length}` },
    { key: "c", label: "À revoir", render: (r) => (r.stops.some((s) => s.status === "conflict") ? <Pill tone="danger">{STOP_STATUS.conflict}</Pill> : "") },
    { key: "s", label: "Statut", render: (r) => <Pill tone={r.status === "closed" ? "success" : r.status === "done" ? "warning" : "info"}>{TOUR_STATUS[r.status]}</Pill> },
  ];
  return (
    <>
      <PageHeader title="Tournées" actions={ctx.has("deliveries.manage") && <NewButton href="/livraisons/nouvelle" label="Nouvelle tournée" />} />
      <Flash sp={sp} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/livraisons" total={total} page={page} rowHref={(r) => `/livraisons/${r.id}`} empty="Aucune tournée. Ajoutez un véhicule, puis planifiez une tournée avec les commandes en attente." exportName="tournees" />
    </>
  );
}
