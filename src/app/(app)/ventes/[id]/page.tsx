import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/flows";
import { scope } from "@/lib/services/scope";
import { Card, DocStatus, Flash, PageHeader, type SP } from "@/components/ui/list";
import DocAction from "@/components/ui/DocAction";
import SaleEditor from "../SaleEditor";
import { saleFormContext } from "../data";
import { saleAction } from "../actions";
import ClearSaleDraft from "../ClearSaleDraft";

export const metadata: Metadata = { title: "Vente" };

const ORDER = { NONE: "", TO_PREPARE: "À préparer", PREPARED: "Préparée", ASSIGNED: "Affectée à une tournée", DELIVERED: "Livrée", PARTIAL: "Partiellement livrée", REFUSED: "Refusée" } as const;

export default async function SalePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx("sales");
  const sc = await scope(ctx);
  const sale = await ctx.db.sale.findFirst({
    where: { id, ...(ctx.has("customers.own") && { customer: { salesRepId: ctx.s.uid } }) },
    include: { customer: true, lines: true, packaging: true, allocations: { include: { payment: true } } },
  });
  if (!sale) notFound();
  const cur = sc.currency;
  const transfer = sale.kind === "TRANSFER_OUT";
  const [articles, packs, users, inbound] = await Promise.all([
    ctx.db.article.findMany({ where: { id: { in: sale.lines.map((l) => l.articleId) } }, select: { id: true, name: true, code: true } }),
    ctx.db.packaging.findMany({ where: { id: { in: sale.packaging.map((p) => p.packagingId) } }, select: { id: true, name: true } }),
    ctx.db.user.findMany({ where: { id: { in: [sale.createdById, sale.validatedById, sale.cancelledById].filter(Boolean) as string[] } }, select: { id: true, name: true } }),
    transfer ? ctx.db.purchase.findFirst({ where: { sourceSaleId: sale.id }, select: { id: true, number: true, status: true } }) : null,
  ]);
  const who = (u: string | null) => users.find((x) => x.id === u)?.name ?? "—";
  const title = sale.number ?? (sale.isOrder ? "Commande" : "Brouillon de vente");

  // Brouillon modifiable : on rouvre l'écran de saisie.
  if (sale.status === "DRAFT" && ctx.has("sales.create")) {
    const f = await saleFormContext(ctx, sale.depotId);
    return (
      <>
        <PageHeader title={title} parent={{ label: transfer ? "Cessions sortantes" : sale.isOrder ? "Commandes en attente" : "Ventes", href: transfer ? "/ventes/cessions" : sale.isOrder ? "/ventes/commandes" : "/ventes" }}
          sub={<span className="flex flex-wrap items-center gap-2"><DocStatus status="DRAFT" />{sale.isOrder && <span className="pill bg-info-soft text-info">{ORDER[sale.orderStatus]}</span>} Créé par {who(sale.createdById)} le {formatDate(sale.createdAt)} · {sc.depotName(sale.depotId)}</span>}
          actions={<>
            {sale.isOrder && sale.orderStatus === "TO_PREPARE" && <DocAction action={saleAction} hidden={{ id, op: "prepared" }} label="Marquer préparée" />}
            <DocAction action={saleAction} hidden={{ id, op: "delete" }} label="Supprimer le brouillon" tone="danger" confirm="Supprimer définitivement ce brouillon ?" />
          </>} />
        <Flash sp={sp} />
      {sp.ok && <ClearSaleDraft />}
        <SaleEditor f={f} mode={transfer ? "transfer" : "normal"} initial={{
          id: sale.id, date: sale.date.toISOString().slice(0, 10), customerId: sale.customerId, kind: sale.kind, delivery: sale.delivery, targetDepotId: sale.targetDepotId, note: sale.note,
          lines: sale.lines.map((l) => ({ articleId: l.articleId, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice), discountPct: Number(l.discountPct) })),
          packaging: sale.packaging.map((p) => ({ packagingId: p.packagingId, out: Number(p.out), returned: Number(p.returned) })), rebate: Number(sale.rebateDeducted),
        }} />
      </>
    );
  }

  const rest = Number(sale.totalDue) - Number(sale.paid);
  const payments = sale.allocations.filter((a) => a.payment.status === "VALIDATED");
  return (
    <>
      <PageHeader title={title} parent={{ label: transfer ? "Cessions sortantes" : "Ventes", href: transfer ? "/ventes/cessions" : "/ventes" }}
        sub={<span className="flex flex-wrap items-center gap-2"><DocStatus status={sale.status} payment={transfer ? null : sale.paymentStatus} /> {formatDate(sale.date)} · {sc.depotName(sale.depotId)}{sale.kind === "FRIDGE" && " · vente frigo"}{sale.delivery && " · à livrer"}</span>}
        actions={<>
          {sale.status === "VALIDATED" && <Link href={`/impression/vente/${sale.id}`} className="btn btn-secondary" target="_blank">Imprimer</Link>}
          {sale.status === "VALIDATED" && !transfer && rest > 0 && ctx.has("payments.create") && <Link href={`/encaissements/nouveau?client=${sale.customerId}&vente=${sale.id}`} className="btn btn-primary">Encaisser</Link>}
        </>} />
      <Flash sp={sp} />
      {sp.ok && <ClearSaleDraft />}
      {sale.status === "CANCELLED" && <p className="mb-6 rounded-[var(--radius-ui)] bg-danger-soft px-4 py-3 text-danger">Annulée par {who(sale.cancelledById)} le {sale.cancelledAt && formatDate(sale.cancelledAt)} : {sale.cancelReason}</p>}
      {sale.creditForcedBy && <p className="mb-6 rounded-[var(--radius-ui)] bg-warning-soft px-4 py-3 text-warning">Crédit forcé au-delà du plafond par {who(sale.creditForcedBy)}.</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <Card title={transfer ? `Cession vers ${sc.depotName(sale.targetDepotId ?? "")}` : sale.customer.name} sub={transfer ? (inbound ? <>Réception au dépôt de destination : <Link className="text-brand hover:underline" href={`/achats/${inbound.id}`}>{inbound.number ?? "brouillon"}</Link></> : undefined) : <Link className="text-brand hover:underline" href={`/clients/${sale.customerId}`}>{sale.customer.code} · {sale.customer.phone}</Link>}>
            <table className="w-full text-[0.92rem]">
              <thead><tr className="border-b border-line text-left text-[0.8rem] text-ink-3"><th className="py-2 font-medium">Article</th><th className="py-2 text-right font-medium">Quantité</th><th className="py-2 text-right font-medium">Prix</th><th className="py-2 text-right font-medium">Remise</th><th className="py-2 text-right font-medium">HT</th><th className="py-2 text-right font-medium">TTC</th></tr></thead>
              <tbody>{sale.lines.map((l) => { const a = articles.find((x) => x.id === l.articleId); return (
                <tr key={l.id} className="border-b border-line last:border-0"><td className="py-2.5">{a?.name} <span className="text-ink-3">{a?.code}</span></td><td className="num text-right">{formatQty(l.quantity, 3)}</td><td className="num text-right">{formatMoney(l.unitPrice, cur)}</td><td className="num text-right">{Number(l.discountPct) ? `${formatQty(l.discountPct)} %` : "—"}</td><td className="num text-right">{formatMoney(l.amountHT, cur)}</td><td className="num text-right font-medium">{formatMoney(l.amountTTC, cur)}</td></tr>); })}
              </tbody>
            </table>
          </Card>
          {sale.packaging.length > 0 && (
            <Card title="Emballages">
              <table className="w-full text-[0.92rem]">
                <thead><tr className="border-b border-line text-left text-[0.8rem] text-ink-3"><th className="py-2 font-medium">Emballage</th><th className="py-2 text-right font-medium">Sortis</th><th className="py-2 text-right font-medium">Repris</th><th className="py-2 text-right font-medium">Net</th><th className="py-2 text-right font-medium">Caution</th></tr></thead>
                <tbody>{sale.packaging.map((p) => (
                  <tr key={p.id} className="border-b border-line last:border-0"><td className="py-2.5">{packs.find((x) => x.id === p.packagingId)?.name}</td><td className="num text-right">{formatQty(p.out)}</td><td className="num text-right">{formatQty(p.returned)}</td><td className="num text-right">{formatQty(Number(p.out) - Number(p.returned))}</td><td className="num text-right">{formatMoney(p.amount, cur)}</td></tr>))}
                </tbody>
              </table>
            </Card>
          )}
          {!transfer && (
            <Card title="Paiements" sub={payments.length ? undefined : "Aucun paiement rattaché."}>
              {payments.length > 0 && <ul className="divide-y divide-line text-[0.92rem]">{payments.map((a) => (
                <li key={a.id} className="flex justify-between py-2.5"><Link href={`/encaissements/${a.paymentId}`} className="text-brand hover:underline">{a.payment.number} · {formatDate(a.payment.date)} · {PAYMENT_MODES[a.payment.mode] ?? a.payment.mode}</Link><span className="num">{formatMoney(a.amount, cur)}</span></li>))}
              </ul>}
            </Card>
          )}
          <p className="text-[0.84rem] text-ink-3">Créée par {who(sale.createdById)} le {formatDate(sale.createdAt)}{sale.validatedAt && ` · validée par ${who(sale.validatedById)} le ${formatDate(sale.validatedAt)}`}{sale.note && ` · ${sale.note}`}</p>
        </div>
        <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
          <div className="panel p-5 text-[0.92rem]">
            <dl className="space-y-1.5">
              <R k="Total HT" v={formatMoney(sale.totalHT, cur)} /><R k="TVA" v={formatMoney(sale.totalVAT, cur)} />
              {Number(sale.totalTaxes) > 0 && <R k="Accises et taxes" v={formatMoney(sale.totalTaxes, cur)} />}
              <R k="Total TTC" v={formatMoney(sale.totalTTC, cur)} strong />
              {Number(sale.depositAmount) !== 0 && <R k="Caution emballages" v={formatMoney(sale.depositAmount, cur)} />}
              {Number(sale.rebateDeducted) > 0 && <R k="Avoir déduit" v={`− ${formatMoney(sale.rebateDeducted, cur)}`} />}
            </dl>
            <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3"><span className="font-semibold">Net à payer</span><span className="figure num text-[1.4rem] font-semibold">{formatMoney(sale.totalDue, cur)}</span></div>
            {!transfer && <dl className="mt-3 space-y-1.5"><R k="Payé" v={formatMoney(sale.paid, cur)} /><R k="Reste dû" v={formatMoney(rest, cur)} strong /></dl>}
          </div>
          {sale.status === "VALIDATED" && ctx.has("sales.cancel") && (
            <div className="panel flex flex-wrap gap-2 p-5">
              <DocAction action={saleAction} hidden={{ id, op: "unvalidate" }} label="Annuler la validation" confirm="La vente revient en brouillon ; le stock et les emballages sont rétablis. Continuer ?" />
              <DocAction action={saleAction} hidden={{ id, op: "cancel" }} label="Annuler la vente" tone="danger" confirm="L'annulation est définitive et tracée." reason="Motif de l'annulation" />
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

function R({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className="flex justify-between gap-3"><dt className={strong ? "font-medium" : "text-ink-2"}>{k}</dt><dd className={`num ${strong ? "font-semibold" : ""}`}>{v}</dd></div>;
}
