"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/forms";
import { purchaseAction } from "./actions";

/** Règlement d'un achat (RG-ACH-05) : montant prérempli avec le reste à payer. */
export default function SupplierPayForm({ id, rest, cashOpen }: { id: string; rest: number; cashOpen: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(purchaseAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="pay" />
      <label className="block"><span className="label">Montant</span><input name="amount" inputMode="decimal" defaultValue={rest} className="input num mt-2" /></label>
      <label className="block"><span className="label">Mode</span>
        <select name="mode" defaultValue="transfer" className="input mt-2">
          <option value="transfer">Virement</option><option value="cheque">Chèque</option><option value="mobile_money">Mobile Money</option>
          <option value="cash" disabled={!cashOpen}>Espèces (sort de la caisse){cashOpen ? "" : " · caisse fermée"}</option>
        </select>
      </label>
      <label className="block"><span className="label">Référence</span><input name="reference" placeholder="N° de chèque ou de virement" className="input mt-2" /></label>
      {state.error && <p role="alert" className="rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.88rem] text-danger">{state.error}</p>}
      <Go />
    </form>
  );
}

function Go() {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="btn btn-primary w-full">{pending ? "Enregistrement…" : "Enregistrer le règlement"}</button>;
}
