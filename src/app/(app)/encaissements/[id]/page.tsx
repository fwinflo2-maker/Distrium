import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, inWords } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/flows";
import { scope } from "@/lib/services/scope";
import { Card, DocStatus, Flash, PageHeader, type SP } from "@/components/ui/list";
import DocAction from "@/components/ui/DocAction";
import { cancelPayment } from "../actions";

export const metadata: Metadata = { title: "Paiement" };

export default async function PaymentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx("payments");
  const sc = await scope(ctx);
  const p = await ctx.db.payment.findFirst({ where: { id }, include: { customer: true, allocations: { include: { sale: { select: { id: true, number: true, date: true, totalDue: true } } } } } });
  if (!p) notFound();
  const users = await ctx.db.user.findMany({ where: { id: { in: [p.createdById, p.cancelledById].filter(Boolean) as string[] } }, select: { id: true, name: true } });
  const who = (u: string | null) => users.find((x) => x.id === u)?.name ?? "—";
  const m = (v: unknown) => formatMoney(Number(v), sc.currency);
  const allocated = p.allocations.reduce((s, a) => s + Number(a.amount), 0);
  return (
    <>
      <PageHeader title={p.number ?? "Paiement"} parent={{ label: "Encaissements", href: "/encaissements" }}
        sub={<span className="flex items-center gap-2"><DocStatus status={p.status} /> {formatDate(p.date)} · {sc.depotName(p.depotId)} · encaissé par {who(p.createdById)}</span>}
        actions={p.status === "VALIDATED" && <Link href={`/impression/paiement/${p.id}`} target="_blank" className="btn btn-secondary">Imprimer le reçu</Link>} />
      <Flash sp={sp} />
      {p.status === "CANCELLED" && <p className="mb-6 rounded-[var(--radius-ui)] bg-danger-soft px-4 py-3 text-danger">Annulé par {who(p.cancelledById)} le {p.cancelledAt && formatDate(p.cancelledAt)} : {p.cancelReason}</p>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card title={p.customer.name} sub={<Link href={`/clients/${p.customerId}`} className="text-brand hover:underline">{p.customer.code} · {p.customer.phone}</Link>}>
          <p className="text-[1.6rem] font-semibold tracking-tight num">{m(p.amount)}</p>
          <p className="mt-1 text-ink-2 first-letter:uppercase">{inWords(Number(p.amount))} {sc.currency === "XAF" ? "francs CFA" : sc.currency}</p>
          <p className="mt-3 text-[0.92rem]">{PAYMENT_MODES[p.mode] ?? p.mode}{p.reference && ` · réf. ${p.reference}`}</p>
          <h3 className="mt-6 font-semibold">Ventes réglées</h3>
          {p.allocations.length === 0 ? <p className="mt-2 text-ink-3">Aucune : le montant a été porté en avoir client.</p> : (
            <ul className="mt-2 divide-y divide-line text-[0.92rem]">{p.allocations.map((a) => (
              <li key={a.id} className="flex justify-between py-2.5"><Link href={`/ventes/${a.sale.id}`} className="text-brand hover:underline">{a.sale.number} · {formatDate(a.sale.date)}</Link><span className="num">{m(a.amount)}</span></li>))}
            </ul>)}
          {Number(p.amount) - allocated > 0.005 && <p className="mt-3 text-[0.92rem] text-info">Avoir créé : {m(Number(p.amount) - allocated)}</p>}
        </Card>
        {p.status === "VALIDATED" && ctx.has("payments.cancel") && (
          <aside className="panel flex flex-wrap gap-2 self-start p-5">
            <DocAction action={cancelPayment} hidden={{ id }} label="Annuler le paiement" tone="danger" confirm="Le reste dû des ventes concernées sera rétabli. L'annulation est tracée." reason="Motif de l'annulation" />
          </aside>
        )}
      </div>
    </>
  );
}
