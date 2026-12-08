import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { PAYMENT_MODES } from "@/lib/flows";
import { scope } from "@/lib/services/scope";
import { PageHeader, one, type SP } from "@/components/ui/list";
import PaymentForm from "../PaymentForm";

export const metadata: Metadata = { title: "Nouveau paiement" };

export default async function NewPaymentPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("payments", "payments.create");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home ?? "";
  const own = ctx.has("customers.own") ? { salesRepId: ctx.s.uid } : {};
  const [customers, sales, cash] = await Promise.all([
    ctx.db.customer.findMany({ where: own, orderBy: { name: "asc" }, select: { id: true, name: true, code: true, phone: true, creditBalance: true, isWalkIn: true } }),
    ctx.db.sale.findMany({ where: { status: "VALIDATED", paymentStatus: { not: "PAID" }, customer: own }, orderBy: { date: "asc" }, select: { id: true, customerId: true, number: true, date: true, totalDue: true, paid: true } }),
    ctx.db.cashSession.findFirst({ where: { depotId, closedAt: null } }),
  ]);
  return (
    <>
      <PageHeader title="Nouveau paiement" parent={{ label: "Encaissements", href: "/encaissements" }} sub="Le paiement est affecté aux ventes impayées, de la plus ancienne à la plus récente ; cochez des ventes pour choisir vous-même." />
      <PaymentForm depotId={depotId} depots={sc.fixed ? [] : sc.depotOptions} currency={sc.currency} decimals={sc.decimals} cashOpen={!!cash}
        initialCustomer={one(sp, "client") || undefined} initialSale={one(sp, "vente") || undefined}
        modes={[...(sc.cfg.cash.paymentModes as string[]), "credit"].map((m) => ({ value: m, label: PAYMENT_MODES[m] ?? m }))}
        customers={customers.map((c) => ({ id: c.id, name: c.name, code: c.code, phone: c.phone, credit: Number(c.creditBalance), isWalkIn: c.isWalkIn }))}
        sales={sales.map((s) => ({ id: s.id, customerId: s.customerId, number: s.number ?? "—", date: s.date.toISOString(), due: Number(s.totalDue) - Number(s.paid), total: Number(s.totalDue) }))} />
    </>
  );
}
