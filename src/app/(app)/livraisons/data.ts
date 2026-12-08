import "server-only";
import type { Ctx } from "@/lib/auth";
import { scope } from "@/lib/services/scope";
import type { TourOptions } from "./Forms";

export async function tourOptions(ctx: Ctx, tourId?: string): Promise<TourOptions & { today: string }> {
  const sc = await scope(ctx);
  const [vehicles, drivers, orders, busy] = await Promise.all([
    ctx.db.vehicle.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    ctx.db.user.findMany({ where: { active: true, role: "DRIVER" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ctx.db.sale.findMany({ where: { status: "DRAFT", kind: "NORMAL", OR: [{ isOrder: true }, { delivery: true }], ...sc.depotWhere }, include: { customer: true, lines: true }, orderBy: { date: "asc" } }),
    ctx.db.tourStop.findMany({ where: { status: "pending", tour: { status: { not: "closed" }, ...(tourId && { id: { not: tourId } }) } }, select: { saleId: true } }),
  ]);
  const taken = new Set(busy.map((b) => b.saleId));
  return {
    depots: sc.depots.filter((d) => !sc.fixed || d.id === sc.home),
    vehicles: vehicles.map((v) => ({ id: v.id, name: `${v.name} ${v.plate}`, capacity: v.capacity, driverId: v.driverId })),
    drivers,
    orders: orders.filter((o) => !taken.has(o.id)).map((o) => ({ id: o.id, depotId: o.depotId, customer: o.customer.name, district: o.customer.district, cases: o.lines.reduce((a, l) => a + Number(l.quantity), 0), total: Number(o.totalDue) })),
    currency: sc.currency,
    today: sc.today.toISOString().slice(0, 10),
  };
}
