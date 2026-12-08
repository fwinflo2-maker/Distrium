import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDate, formatMoney, inWords } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/flows";
import { can } from "@/lib/permissions";
import PrintBar from "../../Print";
import { printCtx } from "../../data";

export const metadata: Metadata = { title: "Reçu" };

/** Reçu de paiement 80 mm / A5 : montant en chiffres et en lettres, mode, ventes réglées (§ 10.2). */
export default async function PrintPayment({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { s, db, company, cfg } = await printCtx();
  if (!can(s.role, "payments")) notFound();
  const p = await db.payment.findFirst({ where: { id, status: "VALIDATED" }, include: { customer: true, allocations: { include: { sale: { select: { number: true, date: true } } } } } });
  if (!p) notFound();
  const user = await db.user.findFirst({ where: { id: p.createdById }, select: { name: true } });
  const m = (v: unknown) => formatMoney(Number(v), company.currency);
  const ticket = cfg.printing.format === "80mm";
  return (
    <main className={`mx-auto bg-white p-6 text-[#111] ${ticket ? "max-w-[80mm] text-[12px]" : "max-w-[148mm] text-[13px]"}`}>
      <style>{`@page { size: ${ticket ? "80mm auto" : "A5"}; margin: ${ticket ? "4mm" : "12mm"}; }`}</style>
      <PrintBar auto={false} back={`/encaissements/${p.id}`} />
      <div className="text-center"><div className="text-[1.15em] font-bold">{company.legalName}</div>{company.phone && <div>Tél. {company.phone}</div>}</div>
      <div className="mt-3 text-center text-[1.2em] font-bold">Reçu de paiement</div>
      <div className="text-center font-mono">{p.number}</div>
      <div className="text-center">{formatDate(p.date)} · {user?.name}</div>
      <div className="mt-3 border-y border-dashed border-black py-2"><b>{p.customer.name}</b> · {p.customer.code}</div>
      <div className="mt-3 text-center text-[1.5em] font-bold tabular-nums">{m(p.amount)}</div>
      <div className="text-center first-letter:uppercase">{inWords(Number(p.amount))} {company.currency === "XAF" ? "francs CFA" : company.currency}</div>
      <div className="mt-2 text-center">{PAYMENT_MODES[p.mode] ?? p.mode}{p.reference && ` · réf. ${p.reference}`}</div>
      <div className="mt-3 font-semibold">Ventes réglées</div>
      {p.allocations.length ? p.allocations.map((a) => <div key={a.id} className="flex justify-between"><span>{a.sale.number} du {formatDate(a.sale.date)}</span><span className="tabular-nums">{m(a.amount)}</span></div>) : <div>Avoir client</div>}
      <div className="mt-6 flex justify-between"><span>Signature client</span><span>Signature caissier</span></div>
    </main>
  );
}
