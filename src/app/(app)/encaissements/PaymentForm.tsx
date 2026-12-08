"use client";
import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { allocate } from "@/lib/flows";
import type { FormState } from "@/lib/forms";
import { createPayment } from "./actions";

interface C { id: string; name: string; code: string; phone: string; credit: number; isWalkIn: boolean }
interface S { id: string; customerId: string; number: string; date: string; due: number; total: number }

const parse = (s: string) => { const v = Number(String(s).replace(/[\s  ]/g, "").replace(",", ".")); return Number.isFinite(v) ? v : 0; };
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function PaymentForm({ customers, sales, modes, depots, depotId, currency, decimals, initialCustomer, initialSale, cashOpen }: {
  customers: C[]; sales: S[]; modes: { value: string; label: string }[]; depots: { value: string; label: string }[]; depotId: string; currency: string; decimals: number; initialCustomer?: string; initialSale?: string; cashOpen: boolean;
}) {
  const money = (v: number) => `${new Intl.NumberFormat("fr-FR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(v).replace(/ | /g, " ")} ${currency === "XAF" ? "F" : currency}`;
  const [state, action] = useActionState<FormState, FormData>(createPayment, {});
  const v = state.values ?? {};
  const [customerId, setCustomerId] = useState(v.customerId ?? initialCustomer ?? "");
  const [q, setQ] = useState("");
  const [amount, setAmount] = useState(v.amount ?? "");
  const [mode, setMode] = useState(v.mode ?? modes[0]?.value ?? "cash");
  const [manual, setManual] = useState<string[] | null>(initialSale ? [initialSale] : null);
  const c = customers.find((x) => x.id === customerId);
  const open = sales.filter((s) => s.customerId === customerId);
  const totalDue = open.reduce((x, s) => x + s.due, 0);
  const alloc = useMemo(() => allocate(parse(amount), open, decimals, manual ?? undefined), [amount, open, decimals, manual]);
  const found = useMemo(() => { const t = norm(q.trim()); return t ? customers.filter((x) => !x.isWalkIn && norm(`${x.name} ${x.code} ${x.phone}`).includes(t)).slice(0, 8) : []; }, [q, customers]);
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]" noValidate>
      <input type="hidden" name="customerId" value={customerId} />
      <div className="min-w-0 space-y-6">
        <section className="panel p-5">
          {c ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><div className="text-[1.05rem] font-semibold">{c.name}</div><div className="text-[0.88rem] text-ink-3">{c.code} · {c.phone}{c.credit > 0 && ` · avoir ${money(c.credit)}`}</div></div>
              <button type="button" className="btn btn-ghost" onClick={() => { setCustomerId(""); setManual(null); }}>Changer de client</button>
            </div>
          ) : (
            <div className="relative">
              <label className="label" htmlFor="cq">Client *</label>
              <input id="cq" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, code ou téléphone" className="input mt-2" />
              {err.customerId && <p className="mt-1.5 text-[0.84rem] font-medium text-danger">{err.customerId}</p>}
              {found.length > 0 && <ul className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-[var(--radius-ui)] border border-line bg-layer shadow-[var(--shadow-lift)]">
                {found.map((x) => <li key={x.id}><button type="button" onClick={() => { setCustomerId(x.id); setQ(""); setManual(null); }} className="flex w-full justify-between px-3.5 py-2.5 text-left text-[0.92rem] hover:bg-brand-soft"><span><b className="font-medium">{x.name}</b> <span className="text-ink-3">{x.code}</span></span><span className="text-ink-3">{x.phone}</span></button></li>)}
              </ul>}
            </div>
          )}
        </section>
        {c && (
          <section className="panel overflow-hidden">
            <div className="flex items-baseline justify-between border-b border-line px-5 py-3">
              <h2 className="font-semibold">Ventes à régler</h2>
              <span className="text-[0.84rem] text-ink-3">{manual ? <button type="button" className="text-brand hover:underline" onClick={() => setManual(null)}>Revenir à l&apos;affectation automatique</button> : "Affectation automatique : de la plus ancienne à la plus récente"}</span>
            </div>
            {open.length === 0 ? <p className="px-5 py-8 text-center text-ink-3">Aucune vente impayée : le paiement sera enregistré comme avoir client.</p> : (
              <table className="w-full text-[0.92rem]">
                <thead><tr className="border-b border-line text-left text-[0.8rem] text-ink-3"><th className="w-10 py-2 pl-5" /><th className="py-2 font-medium">Vente</th><th className="py-2 font-medium">Date</th><th className="py-2 text-right font-medium">Reste dû</th><th className="py-2 pr-5 text-right font-medium">Affecté</th></tr></thead>
                <tbody>{open.map((s) => {
                  const a = alloc.allocations.find((x) => x.saleId === s.id)?.amount ?? 0;
                  const checked = manual ? manual.includes(s.id) : a > 0;
                  return (
                    <tr key={s.id} className="border-b border-line last:border-0">
                      <td className="py-2.5 pl-5"><input type="checkbox" name="sale" value={s.id} checked={manual ? checked : false} onChange={(e) => setManual((m) => { const cur = m ?? []; return e.target.checked ? [...cur, s.id] : cur.filter((x) => x !== s.id); })} aria-label={`Régler ${s.number}`} className="h-4 w-4 accent-[#155238]" /></td>
                      <td className="font-mono text-[0.84rem]">{s.number}</td><td className="num">{new Date(s.date).toLocaleDateString("fr-FR")}</td>
                      <td className="num text-right">{money(s.due)}</td><td className={`num pr-5 text-right ${a > 0 ? "font-medium text-success" : "text-ink-3"}`}>{a > 0 ? money(a) : "—"}</td>
                    </tr>);
                })}</tbody>
              </table>
            )}
          </section>
        )}
      </div>
      <aside className="xl:sticky xl:top-4 xl:self-start">
        <div className="panel space-y-4 p-5">
          {depots.length > 1 ? (
            <label className="block"><span className="label">Dépôt</span><select name="depotId" defaultValue={depotId} className="input mt-2">{depots.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select></label>
          ) : <input type="hidden" name="depotId" value={depotId} />}
          {c && <div className="flex justify-between text-[0.92rem]"><span className="text-ink-2">Total dû par le client</span><b className="num">{money(totalDue)}</b></div>}
          <label className="block"><span className="label">Mode *</span>
            <select name="mode" value={mode} onChange={(e) => setMode(e.target.value)} className="input mt-2">{modes.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select>
          </label>
          {mode === "cash" && !cashOpen && <p className="text-[0.84rem] font-medium text-danger">Caisse fermée : ouvrez-la pour encaisser des espèces.</p>}
          <label className="block"><span className="label">Montant reçu *</span>
            <input name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="input num mt-2 text-right text-[1.1rem]" aria-invalid={!!err.amount} />
            {c && totalDue > 0 && <button type="button" onClick={() => setAmount(String(totalDue))} className="mt-1.5 text-[0.84rem] text-brand hover:underline">Tout régler ({money(totalDue)})</button>}
            {err.amount && <p className="mt-1.5 text-[0.84rem] font-medium text-danger">{err.amount}</p>}
          </label>
          {mode !== "cash" && <label className="block"><span className="label">Référence {mode === "mobile_money" || mode === "cheque" ? "*" : ""}</span>
            <input name="reference" defaultValue={v.reference} placeholder={mode === "mobile_money" ? "N° de transaction" : mode === "cheque" ? "N° de chèque" : "Référence"} className="input mt-2" />
            {err.reference && <p className="mt-1.5 text-[0.84rem] font-medium text-danger">{err.reference}</p>}
          </label>}
          {alloc.surplus > 0 && c && <p className="rounded-[var(--radius-ui)] bg-info-soft p-3 text-[0.86rem] text-info">Trop-perçu de {money(alloc.surplus)} : il deviendra un avoir utilisable sur une prochaine vente.</p>}
          {state.error && <p role="alert" className="rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.88rem] text-danger">{state.error}</p>}
          <Go disabled={!c} />
          <Link href="/encaissements" className="btn btn-ghost w-full">Annuler</Link>
        </div>
      </aside>
    </form>
  );
}

function Go({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return <button disabled={disabled || pending} className="btn btn-primary !min-h-12 w-full">{pending ? "Enregistrement…" : "Enregistrer le paiement"}</button>;
}
