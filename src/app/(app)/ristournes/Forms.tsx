"use client";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/forms";
import { statementAction } from "./actions";

function Go({ label }: { label: string }) { const { pending } = useFormStatus(); return <button disabled={pending} className="btn btn-primary">{pending ? "En cours…" : label}</button>; }
function Err({ s }: { s: FormState }) { return s.error ? <p role="alert" className="rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.88rem] text-danger sm:col-span-full">{s.error}</p> : null; }

export function CalculateForm({ direction, month }: { direction: "received" | "granted"; month: string }) {
  const [s, a] = useActionState<FormState, FormData>(statementAction, {});
  return (
    <form action={a} className="panel mb-6 flex flex-wrap items-end gap-3 p-4">
      <input type="hidden" name="op" value="calculate" /><input type="hidden" name="direction" value={direction} />
      <label className="block"><span className="label">Période à calculer</span><input type="month" name="month" defaultValue={month} className="input mt-2" /></label>
      <Go label="Calculer les ristournes" />
      <p className="basis-full text-[0.84rem] text-ink-3">Les règles trimestrielles et annuelles sont calculées sur le trimestre ou l&apos;année contenant ce mois. Les relevés validés ne sont pas recalculés.</p>
      <Err s={s} />
    </form>
  );
}

export function SettleForm({ id, rest, granted, cashOpen, articles = [] }: { id: string; rest: number; granted: boolean; cashOpen: boolean; articles?: { id: string; name: string }[] }) {
  const [s, a] = useActionState<FormState, FormData>(statementAction, {});
  const [mode, setMode] = useState(granted ? "credit" : "transfer");
  const goods = mode === "goods";
  return (
    <form action={a} className="space-y-3">
      <input type="hidden" name="op" value="settle" /><input type="hidden" name="id" value={id} />
      {!goods && <label className="block"><span className="label">{granted ? "Montant à reverser" : "Montant versé par le brasseur"}</span><input name="amount" inputMode="decimal" defaultValue={rest} className="input num mt-2" /></label>}
      <label className="block"><span className="label">Mode</span>
        <select name="mode" className="input mt-2" value={mode} onChange={(e) => setMode(e.target.value)}>
          {granted ? <><option value="credit">Avoir sur le compte client</option><option value="goods">Marchandise</option></> : <><option value="transfer">Virement</option><option value="cheque">Chèque</option></>}
          <option value="cash" disabled={!cashOpen}>Espèces{cashOpen ? "" : " · caisse fermée"}</option>
        </select>
      </label>
      {goods ? <>
        <label className="block"><span className="label">Article offert</span><select name="articleId" className="input mt-2">{articles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="block"><span className="label">Nombre de casiers</span><input name="qty" inputMode="decimal" className="input num mt-2" /></label>
        <p className="text-[0.84rem] text-ink-3">Comptés au prix de vente du client, sortis du stock par une vente à 0.</p>
      </> : <label className="block"><span className="label">Référence</span><input name="reference" className="input mt-2" /></label>}
      {!granted && <>
        <label className="block"><span className="label">Justification de l&apos;écart</span><input name="note" className="input mt-2" /></label>
        <label className="flex items-center gap-2 text-[0.92rem]"><input type="checkbox" name="close" className="h-4 w-4" />Solder le relevé même s&apos;il reste un écart</label>
      </>}
      <Err s={s} />
      <Go label="Enregistrer le règlement" />
    </form>
  );
}
