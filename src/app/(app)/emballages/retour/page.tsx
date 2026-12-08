import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { scope } from "@/lib/services/scope";
import { PageHeader, one, type SP } from "@/components/ui/list";
import ReturnForm from "../ReturnForm";

export const metadata: Metadata = { title: "Retour de vides" };

export default async function NewReturnPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("packaging", "packaging.return");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home;
  if (!depotId) return <PageHeader title="Retour de vides" sub="Créez d'abord un dépôt dans Paramètres › Dépôts." />;
  const [balances, packagings, cash, open] = await Promise.all([
    ctx.db.customerPackagingBalance.findMany({ where: { quantity: { gt: 0 } }, include: { customer: { select: { id: true, code: true, name: true, phone: true, depositExempt: true } } } }),
    ctx.db.packaging.findMany({ where: { returnable: true }, orderBy: { name: "asc" } }),
    ctx.db.cashSession.findFirst({ where: { depotId, closedAt: null } }),
    ctx.db.sale.groupBy({ by: ["customerId"], where: { status: "VALIDATED", paymentStatus: { not: "PAID" } }, _sum: { totalDue: true, paid: true } }),
  ]);
  const map = new Map<string, { id: string; code: string; name: string; phone: string | null; exempt: boolean; due: number; balances: Record<string, number> }>();
  for (const b of balances) {
    const c = map.get(b.customerId) ?? { id: b.customer.id, code: b.customer.code, name: b.customer.name, phone: b.customer.phone, exempt: b.customer.depositExempt, due: 0, balances: {} };
    c.balances[b.packagingId] = Number(b.quantity);
    map.set(b.customerId, c);
  }
  for (const o of open) { const c = map.get(o.customerId); if (c) c.due = Number(o._sum.totalDue ?? 0) - Number(o._sum.paid ?? 0); }
  return (
    <>
      <PageHeader title="Retour de vides" parent={{ label: "Emballages", href: "/emballages" }} sub={`Dépôt ${sc.depotName(depotId)} · les vides en bon état entrent au stock de vides du dépôt.`} />
      <ReturnForm initialCustomer={one(sp, "client") || undefined} c={{
        depotId, currency: sc.currency, decimals: sc.decimals, deposit: sc.company?.depositMode === "CASH", retentionPct: sc.cfg.packaging.brokenRetentionPct, cashOpen: !!cash,
        packagings: packagings.map((p) => ({ id: p.id, name: p.name, depositPrice: Number(p.depositPrice) })),
        customers: [...map.values()].sort((a, b) => a.name.localeCompare(b.name)),
      }} />
    </>
  );
}
