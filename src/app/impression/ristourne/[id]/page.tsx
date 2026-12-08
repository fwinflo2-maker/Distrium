import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDate, formatMoney, formatQty, inWords } from "@/lib/money";
import { STATUSES } from "@/lib/rebates";
import { pageCtx } from "@/lib/auth";
import type { StatementDetail } from "@/lib/services/rebates";
import PrintBar from "../../Print";
import { printCtx } from "../../data";

export const metadata: Metadata = { title: "Relevé de ristourne" };

/** Relevé de ristourne A4 : période, volume, calcul détaillé, montant, signatures (§ 8.6). */
export default async function PrintRebate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { s, db, company } = await printCtx();
  const ctx = await pageCtx("rebates");
  const st = await db.rebateStatement.findFirst({ where: { id } });
  if (!st) notFound();
  const received = st.direction === "received";
  const own = ctx.has("customers.own");
  const party = received
    ? own ? null : await db.supplier.findFirst({ where: { id: st.partyId }, select: { name: true, code: true } })
    : await db.customer.findFirst({ where: { id: st.partyId, ...(own && { salesRepId: s.uid }) }, select: { name: true, code: true } });
  if (!party) notFound();
  const d = st.detail as unknown as StatementDetail;
  const m = (v: unknown) => formatMoney(Number(v), company.currency);
  const percent = d.rule.method === "percent" || (d.rule.method === "tiers" && d.rule.basis === "amount");
  const money = d.rule.method === "percent" || d.rule.basis === "amount";
  return (
    <main className="mx-auto max-w-[210mm] bg-white p-8 text-[13px] text-[#111]">
      <style>{`@page { size: A4; margin: 15mm; }`}</style>
      <PrintBar auto={false} back={`/ristournes/${st.id}`} />
      <div className="flex justify-between gap-6">
        <div><div className="text-lg font-bold">{company.legalName}</div>{company.phone && <div>Tél. {company.phone}</div>}</div>
        <div className="text-right"><div className="text-lg font-bold">Relevé de ristourne</div><div>{received ? "À recevoir" : "À reverser"} : {STATUSES[st.status]}</div></div>
      </div>
      <dl className="mt-6 grid grid-cols-[10rem_1fr] gap-y-1 border-y border-black py-3">
        <dt>{received ? "Fournisseur" : "Client"}</dt><dd className="font-semibold">{party.name} ({party.code})</dd>
        <dt>Règle</dt><dd>{d.rule.name}</dd>
        <dt>Période</dt><dd>du {formatDate(st.periodStart)} au {formatDate(st.periodEnd)}</dd>
        <dt>{money ? "Chiffre d'affaires HT" : "Volume"}</dt><dd className="tabular-nums">{money ? m(st.volume) : `${formatQty(st.volume, 2)} casiers`}</dd>
      </dl>
      <table className="mt-5 w-full">
        <thead><tr className="border-b border-black text-left"><th className="py-1">Calcul</th><th className="py-1 text-right">Base</th><th className="py-1 text-right">{percent ? "Taux" : "Valeur"}</th><th className="py-1 text-right">Montant</th></tr></thead>
        <tbody>{d.lines.map((l, i) => (
          <tr key={i} className="border-b border-[#ccc]"><td className="py-1">{l.label}</td><td className="py-1 text-right tabular-nums">{money ? m(l.base) : formatQty(l.base, 2)}</td><td className="py-1 text-right tabular-nums">{percent ? `${formatQty(l.value, 2)} %` : m(l.value)}</td><td className="py-1 text-right tabular-nums">{m(l.amount)}</td></tr>
        ))}</tbody>
      </table>
      <div className="mt-4 text-right text-xl font-bold tabular-nums">{m(st.amount)}</div>
      <div className="text-right first-letter:uppercase">{inWords(Number(st.amount))} {company.currency === "XAF" ? "francs CFA" : company.currency}</div>
      {Number(st.settled) > 0 && <div className="mt-2 text-right">Déjà réglé : {m(st.settled)}</div>}
      {d.blocked && <p className="mt-4 font-semibold">Condition non remplie : {d.blocked}</p>}
      <div className="mt-16 flex justify-between"><span>Signature de l&apos;entreprise</span><span>Signature {received ? "du fournisseur" : "du client"}</span></div>
    </main>
  );
}
