import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/flows";
import { can } from "@/lib/permissions";
import PrintBar from "../../Print";
import { printCtx } from "../../data";
import ClearSaleDraft from "@/app/(app)/ventes/ClearSaleDraft";

export const metadata: Metadata = { title: "Impression" };
type SP = Record<string, string | undefined>;

/** Ticket de caisse 80 mm ou facture A4 / A5 selon le paramètre d'impression (§ 10.2). */
export default async function PrintSale({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { s, db, company, cfg } = await printCtx();
  if (!can(s.role, "sales")) notFound();
  const sale = await db.sale.findFirst({ where: { id, status: "VALIDATED" }, include: { customer: true, lines: true, packaging: true, allocations: { include: { payment: true } } } });
  if (!sale) notFound();
  const [arts, packs, depot, cashier, open] = await Promise.all([
    db.article.findMany({ where: { id: { in: sale.lines.map((l) => l.articleId) } }, select: { id: true, name: true } }),
    db.packaging.findMany({ where: { id: { in: sale.packaging.map((p) => p.packagingId) } }, select: { id: true, name: true } }),
    db.depot.findFirst({ where: { id: sale.depotId } }),
    db.user.findFirst({ where: { id: sale.validatedById ?? sale.createdById }, select: { name: true } }),
    db.sale.aggregate({ where: { customerId: sale.customerId, status: "VALIDATED", paymentStatus: { not: "PAID" } }, _sum: { totalDue: true, paid: true } }),
  ]);
  const cur = company.currency;
  const m = (v: unknown) => formatMoney(Number(v), cur);
  const fmt = sp.format ?? cfg.printing.format;
  const ticket = fmt === "80mm";
  const pays = sale.allocations.filter((a) => a.payment.status === "VALIDATED");
  const cashPaid = pays.filter((a) => a.payment.mode === "cash").reduce((x, a) => x + Number(a.amount), 0);
  const rest = Number(sale.totalDue) - Number(sale.paid);
  const balance = Number(open._sum.totalDue ?? 0) - Number(open._sum.paid ?? 0);
  const title = ticket ? "Ticket de caisse" : "Facture";
  const auto = sp.auto === "1" && cfg.printing.copies > 0;

  return (
    <main className={`mx-auto bg-white p-6 text-[#111] print:p-0 ${ticket ? "max-w-[80mm] text-[12px]" : fmt === "A5" ? "max-w-[148mm] text-[12px]" : "max-w-[210mm] text-[13px]"}`}>
      <style>{`@page { size: ${ticket ? "80mm auto" : fmt === "A5" ? "A5" : "A4"}; margin: ${ticket ? "4mm" : "14mm"}; } body { background: white; }`}</style>
      {sp.auto === "1" && <ClearSaleDraft />}
      <PrintBar auto={auto} back={`/ventes/${sale.id}`} again={{ href: "/ventes/comptoir", label: "Nouvelle vente comptoir" }} />
      <header className={ticket ? "text-center" : "flex justify-between gap-6"}>
        <div>
          {company.logoUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={company.logoUrl} alt="" className={`${ticket ? "mx-auto" : ""} mb-2 h-12 w-auto object-contain`} />}
          <div className="text-[1.15em] font-bold">{company.legalName}</div>
          {company.address && <div>{company.address}</div>}
          {company.phone && <div>Tél. {company.phone}</div>}
          {!ticket && <div>{company.taxIdLabel} {company.taxId ?? "—"} · {company.tradeRegisterLabel} {company.tradeRegister ?? "—"}</div>}
          <div>{depot?.name}</div>
        </div>
        <div className={ticket ? "mt-3" : "text-right"}>
          <div className="text-[1.2em] font-bold">{title}</div>
          <div className="font-mono">{sale.number}</div>
          <div>{formatDate(sale.date)} · {sale.validatedAt?.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Brazzaville" })}</div>
          <div>Caissier : {cashier?.name}</div>
        </div>
      </header>
      <section className={`${ticket ? "mt-3 border-y border-dashed border-black py-2" : "mt-6 rounded border border-[#ccc] p-3"}`}>
        <div className="font-semibold">{sale.customer.name}</div>
        {!sale.customer.isWalkIn && <div>{sale.customer.code} · {sale.customer.phone}{sale.customer.district && ` · ${sale.customer.district}`}</div>}
      </section>
      <table className="mt-3 w-full">
        <thead><tr className="border-b border-black text-left"><th className="py-1">Article</th><th className="py-1 text-right">Qté</th><th className="py-1 text-right">P.U.</th>{!ticket && <><th className="py-1 text-right">HT</th><th className="py-1 text-right">TVA</th><th className="py-1 text-right">Taxes</th></>}<th className="py-1 text-right">TTC</th></tr></thead>
        <tbody>{sale.lines.map((l) => (
          <tr key={l.id} className="border-b border-[#ddd] align-top"><td className="py-1">{arts.find((a) => a.id === l.articleId)?.name}{Number(l.discountPct) > 0 && <span> (−{formatQty(l.discountPct)} %)</span>}</td><td className="py-1 text-right tabular-nums">{formatQty(l.quantity)}</td><td className="py-1 text-right tabular-nums">{m(l.unitPrice)}</td>
            {!ticket && <><td className="py-1 text-right tabular-nums">{m(l.amountHT)}</td><td className="py-1 text-right tabular-nums">{m(l.amountVAT)}</td><td className="py-1 text-right tabular-nums">{m(l.amountTax)}</td></>}<td className="py-1 text-right tabular-nums">{m(l.amountTTC)}</td></tr>))}
        </tbody>
      </table>
      <dl className={`mt-3 space-y-0.5 ${ticket ? "" : "ml-auto w-72"}`}>
        <L k="Total HT" v={m(sale.totalHT)} /><L k="TVA" v={m(sale.totalVAT)} />{Number(sale.totalTaxes) > 0 && <L k="Accises et taxes" v={m(sale.totalTaxes)} />}
        <L k="Total TTC" v={m(sale.totalTTC)} b />
        {Number(sale.depositAmount) !== 0 && <L k="Caution emballages" v={m(sale.depositAmount)} />}
        {Number(sale.rebateDeducted) > 0 && <L k="Avoir déduit" v={`− ${m(sale.rebateDeducted)}`} />}
        <L k="NET À PAYER" v={m(sale.totalDue)} b big />
        {pays.map((a) => <L key={a.id} k={`Payé · ${PAYMENT_MODES[a.payment.mode] ?? a.payment.mode}`} v={m(a.amount)} />)}
        {cashPaid > 0 && sp.rendu && <L k="Rendu" v={m(sp.rendu)} />}
        <L k="Reste dû" v={m(rest)} b />
        {!ticket && !sale.customer.isWalkIn && <L k="Solde du client" v={m(balance)} />}
      </dl>
      {sale.packaging.length > 0 && (
        <section className="mt-3">
          <div className="font-semibold">Emballages</div>
          {sale.packaging.map((p) => <div key={p.id} className="flex justify-between"><span>{packs.find((x) => x.id === p.packagingId)?.name}</span><span className="tabular-nums">sortis {formatQty(p.out)} · repris {formatQty(p.returned)}</span></div>)}
        </section>
      )}
      <footer className={`mt-5 ${ticket ? "text-center" : "border-t border-[#ccc] pt-3"} text-[0.9em]`}>
        {cfg.printing.legalFooter && <p className="whitespace-pre-line">{cfg.printing.legalFooter}</p>}
        <p className="mt-1">Merci de votre confiance.</p>
      </footer>
    </main>
  );
}

function L({ k, v, b, big }: { k: string; v: string; b?: boolean; big?: boolean }) {
  return <div className={`flex justify-between gap-4 ${b ? "font-bold" : ""} ${big ? "border-t border-black pt-1 text-[1.15em]" : ""}`}><dt>{k}</dt><dd className="tabular-nums">{v}</dd></div>;
}
