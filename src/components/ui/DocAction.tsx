"use client";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/forms";

type Action = (s: FormState, fd: FormData) => Promise<FormState>;

/**
 * Action sur un document (valider, annuler, supprimer…). Confirmation obligatoire (RG-GEN-04),
 * motif obligatoire pour une annulation (RG-DOC-04), avertissements à confirmer.
 */
export default function DocAction({ action, hidden, label, tone = "secondary", confirm, reason, extra }: {
  action: Action; hidden: Record<string, string>; label: string; tone?: "primary" | "secondary" | "danger" | "ghost";
  confirm?: string; reason?: string; extra?: { name: string; label: string }[];
}) {
  const [state, formAction] = useActionState(action, {});
  const [open, setOpen] = useState(false);
  const cls = { primary: "btn-primary", secondary: "btn-secondary", danger: "btn-ghost border border-danger/30 !text-danger hover:!bg-danger-soft", ghost: "btn-ghost" }[tone];
  const needsPanel = !!reason || !!extra;
  return (
    <div className="contents">
      {needsPanel && !open ? (
        <button type="button" onClick={() => setOpen(true)} className={`btn ${cls}`}>{label}</button>
      ) : (
        <form action={formAction} onSubmit={(e) => { if (confirm && !needsPanel && !window.confirm(confirm)) e.preventDefault(); }}
          className={needsPanel ? "basis-full rounded-[var(--radius-ui)] border border-line bg-layer-2 p-4" : "contents"}>
          {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          {needsPanel && <>
            {confirm && <p className="mb-3 text-[0.92rem] text-ink-2">{confirm}</p>}
            {reason && <label className="block"><span className="label">{reason} *</span><input name="reason" required minLength={3} autoFocus className="input mt-2" /></label>}
            {extra?.map((x) => <label key={x.name} className="mt-3 block"><span className="label">{x.label}</span><input name={x.name} className="input mt-2" /></label>)}
            <div className="mt-3 flex gap-2"><Go label={label} cls={cls} /><button type="button" onClick={() => setOpen(false)} className="btn btn-ghost">Retour</button></div>
          </>}
          {!needsPanel && <Go label={label} cls={cls} />}
          {state.warnings && state.warnings.length > 0 && (
            <div role="alert" className="basis-full rounded-[var(--radius-ui)] border border-warning-line bg-warning-soft p-3 text-[0.88rem] text-warning">
              <ul className="list-disc pl-4">{state.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              <button name="confirm" value="1" className="btn btn-secondary mt-2 !min-h-9">Confirmer quand même</button>
            </div>
          )}
          {state.error && <p role="alert" className="basis-full text-[0.88rem] font-medium text-danger">{state.error}</p>}
        </form>
      )}
    </div>
  );
}

function Go({ label, cls }: { label: string; cls: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className={`btn ${cls}`}>{pending ? "En cours…" : label}</button>;
}
