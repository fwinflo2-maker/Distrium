import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { Flash, PageHeader, type SP } from "@/components/ui/list";
import { VehicleForm } from "../Forms";

export const metadata: Metadata = { title: "Véhicules" };

export default async function VehiclesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("deliveries", "deliveries.manage");
  const [vehicles, drivers] = await Promise.all([
    ctx.db.vehicle.findMany({ orderBy: { name: "asc" } }),
    ctx.db.user.findMany({ where: { active: true, role: "DRIVER" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title="Véhicules" parent={{ label: "Tournées", href: "/livraisons" }} />
      <Flash sp={sp} />
      <div className="space-y-4">
        {vehicles.map((v) => <section key={v.id} className="panel p-5"><VehicleForm v={v} drivers={drivers} /></section>)}
        <section className="panel p-5"><h2 className="mb-4 font-semibold">Nouveau véhicule</h2><VehicleForm key={vehicles.length} drivers={drivers} /></section>
      </div>
    </>
  );
}
