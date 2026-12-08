import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/flows";
import { scope } from "@/lib/services/scope";
import { Card, DocStatus, Flash, PageHeader, type SP } from "@/components/ui/list";
import DocAction from "@/components/ui/DocAction";
import PurchaseEditor from "../PurchaseEditor";
import { expectedRebate } from "@/lib/services/rebates";
import { prisma } from "@/lib/db";
import SupplierPayForm from "../SupplierPayForm";
import { purchaseFormContext } from "../data";
import { purchaseAction } from "../actions";

export const metadata: Metadata = { title: "Achat" };

export default async function PurchasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx("purchases");
  const sc = await scope(ctx);
  const p = await ctx.db.purchase.findFirst({ where: { id }, include: { supplier: true, lines: true, packaging: true } });
  if (!p) notFound();
  const cur = sc.currency;
  const [articles, packs, users, payments, source, cash] = await Promise.all([
    ctx.db.article.findMany({ where: { id: { in: p.lines.map((l) => l.articleId) } }, select: { id: true, name: true, code: true } }),
    ctx.db.packaging.findMany({ where: { id: { in: p.packaging.map((x) => x.packagingId) } }, select: { id: true, name: true } }),
    ctx.db.user.findMany({ where: { id: { in: [p.createdById, p.validatedById, p.cancelledById].filter(Boolean) as string[] } }, select: { id: true, name: true } }),
    ctx.db.supplierPayment.findMany({ where: { purchaseId: id }, orderBy: { createdAt: "asc" } }),
    p.sourceSaleId ? ctx.db.sale.findFirst({ where: { id: p.sourceSaleId }, select: { id: true, number: true, depotId: true } }) : null,
    ctx.db.cashSession.findFirst({ where: { depotId: p.depotId, closedAt: null } }),
  ]);
  const who = (u: string | null) => users.find((x) => x.id === u)?.name ?? "—";
  const title = p.number ?? "Brouillon de réception";
  const parent = p.sourceSaleId ? { label: "Cessions entrantes", href: "/achats/cessions" } : { label: "Achats", href: "/achats" };
  const origin = source && <>Cession {source.number} du dépôt {sc.depotName(source.depotId)}</>;

  const company = await ctx.db.company.findFirst({ select: { rebatesEnabled: true, currency: true, currencyDecimals: true } });
  const expected = company?.rebatesEnabled && !p.sourceSaleId ? await expectedRebate(prisma, ctx.s.tid, p, company.currencyDecimals) : 0;
  const rebateNote = expected > 0 ? <p className="mb-5 rounded-[var(--radius-ui)] bg-success-soft px-4 py-3 text-success">Ristourne attendue sur cet achat : <b className="num">{formatMoney(expected, company!.currency)}</b> (pour information, selon les règles actives{p.status === "DRAFT" ? " et le brouillon enregistré" : ""}).</p> : null;
  if (p.status === "DRAFT" && ctx.has("purchases.create")) {
    const f = await purchaseFormContext(ctx, p.depotId);
    return (
      <>
        <PageHeader title={title} parent={parent}
          sub={<span className="flex flex-wrap items-center gap-2"><DocStatus status="DRAFT" /> Créé par {who(p.createdById)} le {formatDate(p.createdAt)} · {sc.depotName(p.depotId)}{origin && <> · {origin}</>}</span>}
          actions={<DocAction action={purchaseAction} hidden={{ id, op: "delete" }} label="Supprimer le brouillon" tone="danger" confirm="Supprimer définitivement ce brouillon ?" />} />
        <Flash sp={sp} />
        {rebateNote}
        <PurchaseEditor f={f} initial={{
          id: p.id, date: p.date.toISOString().slice(0, 10), supplierId: p.supplierId, deliveryNoteRef: p.deliveryNoteRef, invoiceRef: p.invoiceRef, note: p.note, loadingFees: Number(p.loadingFees),
          lines: p.lines.map((l) => ({ articleId: l.articleId, qtyOrdered: Number(l.qtyOrdered), qtyReceived: Number(l.qtyReceived), unitPrice: Number(l.unitPrice) })),
          packaging: p.packaging.map((x) => ({ packagingId: x.packagingId, returnedEmpty: Number(x.returnedEmpty), receivedFull: Number(x.receivedFull) })),
        }} />
      </>
    );
  }

  const rest = Number(p.totalDue) - Number(p.paid);
  const late = p.status === "VALIDATED" && rest > 0.005 && p.dueDate && p.dueDate < sc.today;
  return (
    <>
      <PageHeader title={title} parent={parent}
        sub={<span className="flex flex-wrap items-center gap-2"><DocStatus status={p.status} /> {formatDate(p.date)} · {sc.depotName(p.depotId)}{origin && <> · {origin}</>}</span>} />
      <Flash sp={sp} />
      {p.status !== "CANCELLED" && rebateNote}
      {p.status === "CANCELLED" && <p className="mb-6 rounded-[var(--radius-ui)] bg-danger-soft px-4 py-3 text-danger">Annulé par {who(p.cancelledById)} le {p.cancelledAt && formatDate(p.cancelledAt)} : {p.cancelReason}</p>}
      {late && <p className="mb-6 rounded-[var(--radius-ui)] bg-danger-soft px-4 py-3 text-danger">Échéance dépassée depuis le {formatDate(p.dueDate!)} : reste {formatMoney(rest, cur)} à régler.</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <Card title={p.supplier.name} sub={[p.deliveryNoteRef && `BL ${p.deliveryNoteRef}`, p.invoiceRef && `Facture ${p.invoiceRef}`].filter(Boolean).join(" · ") || undefined}>
            <table className="w-full text-[0.92rem]">
              <thead><tr className="border-b border-line text-left text-[0.8rem] text-ink-3"><th className="py-2 font-medium">Article</th><th className="py-2 text-right font-medium">Commandé</th><th className="py-2 text-right font-medium">Reçu</th><th className="py-2 text-right font-medium">Prix d&apos;achat</th><th className="py-2 text-right font-medium">Montant</th></tr></thead>
              <tbody>{p.lines.map((l) => { const a = articles.find((x) => x.id === l.articleId); const diff = Number(l.qtyOrdered) > 0 && Number(l.qtyOrdered) !== Number(l.qtyReceived); return (
                <tr key={l.id} className="border-b border-line last:border-0"><td className="py-2.5">{a?.name} <span className="text-ink-3">{a?.code}</span></td><td className="num text-right text-ink-3">{Number(l.qtyOrdered) ? formatQty(l.qtyOrdered) : "—"}</td><td className={`num text-right ${diff ? "font-semibold text-warning" : ""}`}>{formatQty(l.qtyReceived)}</td><td className="num text-right">{formatMoney(l.unitPrice, cur)}</td><td className="num text-right font-medium">{formatMoney(l.amount, cur)}</td></tr>); })}
              </tbody>
            </table>
          </Card>
          {p.packaging.length > 0 && (
            <Card title="Emballages avec le brasseur">
              <table className="w-full text-[0.92rem]">
                <thead><tr className="border-b border-line text-left text-[0.8rem] text-ink-3"><th className="py-2 font-medium">Emballage</th><th className="py-2 text-right font-medium">Vides rendus</th><th className="py-2 text-right font-medium">Pleins reçus</th><th className="py-2 text-right font-medium">Caution</th></tr></thead>
                <tbody>{p.packaging.map((x) => (
                  <tr key={x.id} className="border-b border-line last:border-0"><td className="py-2.5">{packs.find((k) => k.id === x.packagingId)?.name}</td><td className="num text-right">{formatQty(x.returnedEmpty)}</td><td className="num text-right">{formatQty(x.receivedFull)}</td><td className="num text-right">{formatMoney((Number(x.receivedFull) - Number(x.returnedEmpty)) * Number(x.depositUnit), cur)}</td></tr>))}
                </tbody>
              </table>
            </Card>
          )}
          {!p.sourceSaleId && (
            <Card title="Règlements fournisseur" sub={payments.length ? undefined : "Aucun règlement enregistré."}>
              {payments.length > 0 && <ul className="divide-y divide-line text-[0.92rem]">{payments.map((x) => (
                <li key={x.id} className={`flex flex-wrap items-center justify-between gap-2 py-2.5 ${x.status === "CANCELLED" ? "text-ink-3 line-through" : ""}`}>
                  <span>{formatDate(x.date)} · {PAYMENT_MODES[x.mode] ?? x.mode}{x.reference && ` · ${x.reference}`}{x.status === "CANCELLED" && ` · annulé : ${x.cancelReason}`}</span>
                  <span className="flex items-center gap-3"><span className="num">{formatMoney(x.amount, cur)}</span>
                    {x.status === "VALIDATED" && ctx.has("purchases.pay") && <DocAction action={purchaseAction} hidden={{ id, op: "unpay", paymentId: x.id }} label="Annuler" tone="ghost" reason="Motif" confirm="Le règlement sera annulé (et la sortie de caisse s'il était en espèces)." />}
                  </span>
                </li>))}
              </ul>}
            </Card>
          )}
          <p className="text-[0.84rem] text-ink-3">Créé par {who(p.createdById)} le {formatDate(p.createdAt)}{p.validatedAt && ` · validé par ${who(p.validatedById)} le ${formatDate(p.validatedAt)}`}{p.note && ` · ${p.note}`}</p>
        </div>
        <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
          <div className="panel p-5 text-[0.92rem]">
            <dl className="space-y-1.5">
              <R k="Marchandise" v={formatMoney(p.totalGoods, cur)} />
              <R k="Frais de chargement" v={formatMoney(p.loadingFees, cur)} />
              {Number(p.depositAmount) !== 0 && <R k="Caution des emballages" v={formatMoney(p.depositAmount, cur)} />}
            </dl>
            <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3"><span className="font-semibold">Total dû</span><span className="figure num text-[1.4rem] font-semibold">{formatMoney(p.totalDue, cur)}</span></div>
            {p.status === "VALIDATED" && <dl className="mt-3 space-y-1.5"><R k="Payé" v={formatMoney(p.paid, cur)} /><R k="Reste à payer" v={formatMoney(rest, cur)} strong />{p.dueDate && <R k="Échéance" v={formatDate(p.dueDate)} />}</dl>}
          </div>
          {p.status === "VALIDATED" && rest > 0.005 && ctx.has("purchases.pay") && (
            <div className="panel p-5"><h2 className="mb-3 font-semibold">Régler le fournisseur</h2><SupplierPayForm id={id} rest={rest} cashOpen={!!cash} /></div>
          )}
          {p.status === "VALIDATED" && ctx.has("purchases.validate") && (
            <div className="panel flex flex-wrap gap-2 p-5">
              <DocAction action={purchaseAction} hidden={{ id, op: "unvalidate" }} label="Annuler la validation" confirm="La réception revient en brouillon ; les entrées en stock et les mouvements d'emballages sont retirés. Continuer ?" />
              <DocAction action={purchaseAction} hidden={{ id, op: "cancel" }} label="Annuler l'achat" tone="danger" confirm="L'annulation est définitive et tracée." reason="Motif de l'annulation" />
            </div>
          )}
          {p.status === "DRAFT" && ctx.has("purchases.validate") && !ctx.has("purchases.create") && (
            <div className="panel p-5"><DocAction action={purchaseAction} hidden={{ id, op: "validate" }} label="Valider la réception" tone="primary" confirm="Valider la réception ? Le stock sera mis à jour." /></div>
          )}
        </aside>
      </div>
    </>
  );
}

function R({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className="flex justify-between gap-3"><dt className={strong ? "font-medium" : "text-ink-2"}>{k}</dt><dd className={`num ${strong ? "font-semibold" : ""}`}>{v}</dd></div>;
}
