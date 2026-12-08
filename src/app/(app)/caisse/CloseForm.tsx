"use client";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { DENOMINATIONS } from "@/lib/flows";
import type { FormState } from "@/lib/forms";
import { closeCash } from "./actions";

/** Clôture : comptage par coupure, Mobile Money, écart en direct (§ 7.8.1). */
export default function CloseForm({ sessionId, expected, mobileExpected, threshold, currency }: { sessionId: string; expected: number; mobileExpected: number; threshold: number; currency: string }) {
  const [state, action] = useActionState<FormState, FormData>(closeCash, {});
  const [n, setN] = useState<Record<string, string>>({});
  const parse = (s?: string) => { const v = Number(String(s ?? "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(v) ? v : 0; };
  const money = (v: number) => `${new Intl.NumberFormat("fr-FR").format(v).replace(/ | /g, " ")} ${currency === "XAF" ? "F" : currency}`;
  const notes = DENOMINATIONS.filter((d) => d >= 500), coins = DENOMINATIONS.filter((d) => d < 500);
  const counted = notes.reduce((s, d) => s + d * parse(n[d]), 0) + coins.reduce((s, d) => s + d * parse(n[d]), 0) + parse(n.coins);
  const diff = counted - expected;
  const big = Math.abs(diff) > threshold;
  return (
    <form action={action} noValidate>
      <input type="hidden" name="sessionId" value={sessionId} />
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {notes.map((d) => (
          <label key={d} className="flex items-center justify-between gap-3">
            <span className="num w-24 text-ink-2">{money(d)}</span>
            <input name={`n${d}`} inputMode="numeric" value={n[d] ?? ""} onChange={(e) => setN({ ...n, [d]: e.target.value })} placeholder="0" aria-label={`Nombre de billets de ${d}`} className="input num !min-h-10 w-24 text-right" />
            <span className="num w-28 text-right text-ink-3">{money(d * parse(n[d]))}</span>
          </label>
        ))}
        <label className="flex items-center justify-between gap-3">
          <span className="w-24 text-ink-2">Pièces</span>
          <input name="ncoins" inputMode="numeric" value={n.coins ?? ""} onChange={(e) => setN({ ...n, coins: e.target.value })} placeholder="montant" aria-label="Montant total des pièces" className="input num !min-h-10 w-24 text-right" />
          <span className="num w-28 text-right text-ink-3">{money(parse(n.coins))}</span>
        </label>
      </div>
      <label className="mt-5 flex max-w-md items-center justify-between gap-3">
        <span className="text-ink-2">Mobile Money compté <span className="text-[0.84rem] text-ink-3">(attendu {money(mobileExpected)})</span></span>
        <input name="mobile" inputMode="numeric" placeholder="0" className="input num !min-h-10 w-32 text-right" />
      </label>
      <dl className="mt-6 grid max-w-md gap-1.5 rounded-[var(--radius-ui)] bg-layer-2 p-4 text-[0.94rem]">
        <div className="flex justify-between"><dt>Solde théorique</dt><dd className="num">{money(expected)}</dd></div>
        <div className="flex justify-between"><dt>Solde compté</dt><dd className="num font-semibold">{money(counted)}</dd></div>
        <div className={`flex justify-between font-semibold ${diff === 0 ? "text-success" : big ? "text-danger" : "text-warning"}`}><dt>Écart</dt><dd className="num">{diff > 0 ? "+" : ""}{money(diff)}</dd></div>
      </dl>
      {(big || state.fieldErrors?.reason) && (
        <label className="mt-4 block max-w-md"><span className="label">Motif de l&apos;écart *</span>
          <input name="reason" className="input mt-2" aria-invalid={!!state.fieldErrors?.reason} />
          <span className="mt-1.5 block text-[0.84rem] text-ink-3">Obligatoire au-delà de {money(threshold)} d&apos;écart.</span>
        </label>
      )}
      {state.error && <p role="alert" className="mt-4 max-w-xl rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.9rem] text-danger">{state.error}</p>}
      <Go />
    </form>
  );
}

function Go() {
  const { pending } = useFormStatus();
  return <button disabled={pending} onClick={(e) => { if (!window.confirm("Clôturer la caisse ? Plus aucun encaissement en espèces ne sera possible sur cette session.")) e.preventDefault(); }} className="btn btn-primary mt-5">{pending ? "Clôture…" : "Clôturer la caisse"}</button>;
}
