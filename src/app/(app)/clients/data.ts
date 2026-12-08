import "server-only";
import type { Ctx } from "@/lib/auth";
import { getCountry } from "@/lib/countries";

export async function customerFormContext(ctx: Ctx) {
  const [company, types, reps] = await Promise.all([
    ctx.db.company.findFirst({ select: { currency: true, countryCode: true } }),
    ctx.db.customerType.findMany({ orderBy: { name: "asc" } }),
    ctx.db.user.findMany({ where: { role: "SALES", active: true }, orderBy: { name: "asc" } }),
  ]);
  return {
    currency: company?.currency ?? "XAF",
    phonePrefix: getCountry(company?.countryCode ?? "CG").phonePrefix,
    types: types.map((t) => ({ value: t.id, label: t.name })),
    reps: reps.map((u) => ({ value: u.id, label: u.name })),
    canManage: ctx.has("customers.write"),
    canCredit: ctx.has("customers.credit"),
    own: ctx.has("customers.own"),
  };
}

/** Encours (RG-CLI-03) = Σ (totalDû − payé) des ventes validées non soldées. */
export async function outstanding(ctx: Ctx, customerIds: string[]) {
  if (!customerIds.length) return new Map<string, number>();
  const g = await ctx.db.sale.groupBy({
    by: ["customerId"], where: { customerId: { in: customerIds }, status: "VALIDATED", paymentStatus: { not: "PAID" } },
    _sum: { totalDue: true, paid: true },
  });
  return new Map(g.map((r) => [r.customerId, Number(r._sum.totalDue ?? 0) - Number(r._sum.paid ?? 0)]));
}
