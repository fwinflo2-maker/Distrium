import "server-only";
import type { Ctx } from "@/lib/auth";
import { scope } from "@/lib/services/scope";
import type { RuleOptions } from "./RuleForm";

export async function ruleOptions(ctx: Ctx): Promise<RuleOptions> {
  const sc = await scope(ctx);
  const sel = { select: { id: true, name: true }, orderBy: { name: "asc" as const } };
  const [suppliers, categories, articles, customerTypes, customers] = await Promise.all([
    ctx.db.supplier.findMany(sel), ctx.db.category.findMany(sel), ctx.db.article.findMany(sel), ctx.db.customerType.findMany(sel),
    ctx.db.customer.findMany({ ...sel, where: { isWalkIn: false } }),
  ]);
  return { suppliers, categories, articles, customerTypes, customers, currency: sc.currency, decimals: sc.decimals, today: sc.today.toISOString().slice(0, 10) };
}
