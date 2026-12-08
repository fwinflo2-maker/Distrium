"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/forms";
import { breakageAction } from "./actions";

export default function BreakageForm({ depotId, packagings }: { depotId: string; packagings: { id: string; name: string; empties: number }[] }) {
  const [state, action] = useActionState<FormState, FormData>(breakageAction, {});
  return (
    <form action={action} className="grid items-end gap-3 sm:grid-cols-[1fr_8rem_12rem_auto]">
      <input type="hidden" name="depotId" value={depotId} />
      <label className="block"><span className="label">Emballage</span>
        <select name="packagingId" className="input mt-2" aria-invalid={!!state.fieldErrors?.packagingId}><option value="">Choisir…</option>{packagings.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.empties} vides</option>)}</select>
      </label>
      <label className="block"><span className="label">Quantité</span><input name="quantity" inputMode="decimal" className="input num mt-2" /></label>
      <label className="block"><span className="label">Cause</span><select name="cause" className="input mt-2"><option value="handling">Manutention</option><option value="transport">Transport</option></select></label>
      <Go />
      {state.error && <p role="alert" className="rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.88rem] text-danger sm:col-span-4">{state.error}</p>}
    </form>
  );
}

function Go() {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="btn btn-primary">{pending ? "Enregistrement…" : "Enregistrer la casse"}</button>;
}
