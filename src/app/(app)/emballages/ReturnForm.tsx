"use client";
import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { returnRefund } from "@/lib/flows";
import type { FormState } from "@/lib/forms";
import { saveReturnAction } from "./actions";

export interface ReturnCtx {
  depotId: string; currency: string; decimals: number; deposit: boolean; retentionPct: number; cashOpen: boolean;
  packagings: { id: string; name: string; depositPrice: number }[];
  customers: { id: string; code: string; name: string; phone: string | null; exempt: boolean; due: number; balances: Record<string, number> }[];
}

export default function ReturnForm({ c, initialCustomer }: { c: ReturnCtx; initialCustomer?: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveReturnAction, {});
  const [cid, setCid] = useState(initialCustomer ?? "");
  const [q, setQ] = useState("");
  const [good, setGood] = useState<Record<string, string>>({});
  const [broken, setBroken] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<"cash" | "debt" | "credit">("debt");
  const parse = (s?: string) => { const v = Number(String(s ?? "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(v) ? v : 0; };
  const qty = (v: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(v);
  const money = (v: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: c.decimals }).format(v).replace(/\u00a0|\u202f/g, "\u202f")}\u00a0${c.currency === "XAF" ? "F" : c.currency}`;
  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const found = useMemo(() => { const t = norm(q.trim()); return t ? c.customers.filter((x) => norm(`${x.name} ${x.code} ${x.phone ?? ""}`).includes(t)).slice(0, 8) : []; }, [q, c.customers]);
  const cust = c.customers.find((x) => x.id === cid);
  const rows = cust ? c.packagings.filter((p) => (cust.balances[p.id] ?? 0) > 0) : [];
  const lines = rows.map((p) => ({ packagingId: p.id, goodQty: parse(good[p.id]), brokenQty: parse(broken[p.id]), depositPrice: p.depositPrice }));
  const refund = c.deposit && cust && !cust.exempt ? returnRefund(lines, c.retentionPct, c.decimals) : 0;
  const payload = JSON.stringify({ depotId: c.depotId, customerId: cid, refundMode: mode, lines: lines.map(({ packagingId, goodQty, brokenQty }) => ({ packagingId, goodQty, brokenQty })) });
  const pick = (id: string) => { setCid(id); setQ(""); setGood({}); setBroken({}); };

  return (
    <form action={action} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <input type="hidden" name="payload" value={payload} />
      <div className="min-w-0 space-y-6">
        <section className="panel relative p-5">
          <label className="block"><span className="label">Client *</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={cust ? `${cust.name} (${cust.code}) · taper pour changer` : "Nom, code ou téléphone"} className="input mt-2"
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (found[0]) pick(found[0].id); } }} />
          </label>
          {found.length > 0 && <ul className="absolute inset-x-5 z-20 mt-1 overflow-hidden rounded-[var(--radius-ui)] border border-line bg-layer shadow-[var(--shadow-lift)]">
            {found.map((x) => <li key={x.id}><button type="button" onMouseDown={(e) => { e.preventDefault(); pick(x.id); }} className="flex w-full justify-between px-3.5 py-2.5 text-left text-[0.92rem] hover:bg-brand-soft"><span className="font-medium">{x.name}</span><span className="text-ink-3">{x.code}</span></button></li>)}
          </ul>}
          {cust && <p className="mt-3 text-[0.9rem] text-ink-2"><b className="font-medium text-ink">{cust.name}</b> · {cust.code}{cust.phone && ` · ${cust.phone}`}{cust.due > 0 && ` · reste dû ${money(cust.due)}`}</p>}
          {!cust && c.customers.length === 0 && <p className="mt-3 text-[0.9rem] text-ink-3">Aucun client ne détient d&apos;emballages consignés.</p>}
        </section>
        {cust && (
          <section className="panel overflow-hidden">
            {rows.length === 0 ? <p className="px-5 py-8 text-center text-ink-3">Ce client ne détient aucun emballage.</p> : (
              <table className="w-full text-[0.92rem]">
                <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">Emballage</th><th className="px-3 text-right font-medium">Détenus</th><th className="px-3 font-medium">Rendus en bon état</th><th className="px-3 font-medium">Cassés</th><th className="px-5 text-right font-medium">Reste chez le client</th></tr></thead>
                <tbody>{rows.map((p) => { const held = cust.balances[p.id] ?? 0; const left = held - parse(good[p.id]) - parse(broken[p.id]); return (
                  <tr key={p.id} className="border-b border-line last:border-0">
                    <td className="px-5 py-2.5">{p.name}</td><td className="num px-3 text-right">{qty(held)}</td>
                    <td className="px-3"><input inputMode="decimal" value={good[p.id] ?? ""} placeholder="0" onChange={(e) => setGood({ ...good, [p.id]: e.target.value })} aria-label={`${p.name} rendus en bon état`} className="input num !min-h-10 w-24 text-right" /></td>
                    <td className="px-3"><input inputMode="decimal" value={broken[p.id] ?? ""} placeholder="0" onChange={(e) => setBroken({ ...broken, [p.id]: e.target.value })} aria-label={`${p.name} cassés`} className="input num !min-h-10 w-24 text-right" /></td>
                    <td className={`num px-5 text-right ${left < 0 ? "font-semibold text-danger" : ""}`}>{qty(left)}</td>
                  </tr>); })}</tbody>
              </table>
            )}
          </section>
        )}
      </div>
      <aside className="xl:sticky xl:top-4 xl:self-start">
        <div className="panel p-5 text-[0.92rem]">
          <div className="flex items-baseline justify-between"><span className="font-semibold">Caution à rendre</span><span className="figure num text-[1.4rem] font-semibold">{money(refund)}</span></div>
          {!c.deposit && <p className="mt-2 text-[0.84rem] text-ink-3">Emballages prêtés sans caution : seul le solde du client change.</p>}
          {c.deposit && c.retentionPct > 0 && <p className="mt-2 text-[0.84rem] text-ink-3">Les emballages cassés sont remboursés à {100 - c.retentionPct} %.</p>}
          {refund > 0 && (
            <fieldset className="mt-4 space-y-2"><legend className="label mb-1">Remboursement</legend>
              {([["debt", "Déduire de sa dette"], ["credit", "Mettre en avoir"], ["cash", "Rendre en espèces"]] as const).map(([v, l]) => (
                <label key={v} className="flex items-center gap-2"><input type="radio" name="mode" checked={mode === v} disabled={v === "cash" && !c.cashOpen} onChange={() => setMode(v)} />{l}{v === "cash" && !c.cashOpen && <span className="text-ink-3"> · caisse fermée</span>}</label>
              ))}
            </fieldset>
          )}
          {state.error && <p role="alert" className="mt-4 rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.88rem] text-danger">{state.error}</p>}
          <Go disabled={!cust || lines.every((l) => !l.goodQty && !l.brokenQty)} />
        </div>
      </aside>
    </form>
  );
}

function Go({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return <button disabled={disabled || pending} className="btn btn-primary mt-5 !min-h-12 w-full">{pending ? "Enregistrement…" : "Enregistrer le retour"}</button>;
}
