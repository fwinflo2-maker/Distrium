import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import type { Basis, Method } from "@/lib/rebates";
import type { Conditions } from "@/lib/services/rebates";
import { PageHeader } from "@/components/ui/list";
import RuleForm from "../../RuleForm";
import { ruleOptions } from "../../data";

export const metadata: Metadata = { title: "Règle de ristourne" };

export default async function RulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await pageCtx("rebates", "rebates.manage");
  const r = await ctx.db.rebateRule.findFirst({ where: { id } });
  if (!r) notFound();
  const c = r.conditions as Conditions | null;
  return (
    <>
      <PageHeader title={r.name} parent={{ label: "Règles", href: "/ristournes/regles" }} sub="Une modification ne change pas les relevés déjà validés." />
      <RuleForm o={await ruleOptions(ctx)} initial={{
        id: r.id, name: r.name, direction: r.direction as "received" | "granted", method: r.method as Method, basis: r.basis as Basis, value: Number(r.value),
        tiers: (r.tiers as unknown as { from: number; value: number }[]) ?? [], tierMode: (r.tierMode as "whole" | "progressive") ?? "progressive", target: r.target == null ? null : Number(r.target),
        filters: (r.filters as Record<string, string[]>) ?? {}, period: r.period, startDate: r.startDate.toISOString().slice(0, 10), endDate: r.endDate?.toISOString().slice(0, 10) ?? null,
        upToDate: !!c?.upToDate, minReturnPct: c?.minReturnPct ?? null, exclusive: r.exclusive, active: r.active,
      }} />
    </>
  );
}
