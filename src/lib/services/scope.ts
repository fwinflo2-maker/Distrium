// Dépôt actif (RG-GEN-08) et date de travail, communs aux écrans du Lot 2.
import "server-only";
import type { Ctx } from "@/lib/auth";
import { one, type SP } from "@/components/ui/list";
import { readSettings } from "@/lib/settings";
import { workDate } from "./dashboard";

export async function scope(ctx: Ctx, sp: SP = {}) {
  const [depots, company] = await Promise.all([
    ctx.db.depot.findMany({ where: { active: true, isVehicle: false }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    ctx.db.company.findFirst(),
  ]);
  const fixed = ctx.s.depotId && !ctx.s.allDepots ? ctx.s.depotId : null;
  const asked = one(sp, "depot");
  // Seuls l'administrateur et le gérant général voient « Tous les dépôts ».
  const filter = fixed ?? (asked && depots.some((d) => d.id === asked) ? asked : null);
  const home = fixed ?? ctx.s.depotId ?? depots[0]?.id ?? null;
  return {
    depots, filter, home, fixed: !!fixed,
    depotWhere: filter ? { depotId: filter } : {},
    depotOptions: depots.map((d) => ({ value: d.id, label: d.name })),
    depotName: (id: string) => depots.find((d) => d.id === id)?.name ?? "—",
    today: workDate(),
    currency: company?.currency ?? "XAF",
    decimals: company?.currencyDecimals ?? 0,
    company,
    cfg: readSettings(company?.settings),
    isManager: ctx.has("docs.supervise"),
  };
}

export const iso = (d: Date) => d.toISOString().slice(0, 10);
