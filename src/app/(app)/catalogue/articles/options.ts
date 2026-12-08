import "server-only";
import type { Ctx } from "@/lib/auth";
import { readSettings } from "@/lib/settings";

/** Listes et contexte du formulaire article. */
export async function articleFormContext(ctx: Ctx) {
  const [company, categories, suppliers, packagings, types] = await Promise.all([
    ctx.db.company.findFirst(),
    ctx.db.category.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    ctx.db.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    ctx.db.packaging.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
    ctx.db.customerType.findMany({ orderBy: { name: "asc" } }),
  ]);
  return {
    currency: company?.currency ?? "XAF",
    regulated: company?.priceMode === "REGULATED",
    retailUnit: readSettings(company?.settings).sales.retailUnit,
    categories: categories.map((c) => ({ value: c.id, label: c.name })),
    suppliers: suppliers.map((s) => ({ value: s.id, label: s.name })),
    packagings: packagings.map((p) => ({ value: p.id, label: `${p.name} (${p.code})` })),
    types: types.map((t) => ({ id: t.id, name: t.name, rule: t.usesWholesalePrice ? "prix de gros" : "prix de détail" })),
    canPrices: ctx.has("prices.write"),
    canCosts: ctx.has("costs.read"),
  };
}
