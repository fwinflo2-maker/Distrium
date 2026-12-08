"use client";
import Link from "next/link";
import { createContext, useActionState, useContext, useId, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/forms";

type Action = (state: FormState, fd: FormData) => Promise<FormState>;
const Ctx = createContext<{ state: FormState; readOnly: boolean }>({ state: {}, readOnly: false });

/**
 * Formulaire relié à une action serveur : erreurs par champ, avertissements à confirmer
 * (« Enregistrer quand même »), valeurs conservées après une erreur.
 */
export function ActionForm({ action, children, submitLabel = "Enregistrer", cancelHref, readOnly = false, className = "", footer = true, hidden }: {
  action: Action; children: ReactNode; submitLabel?: string; cancelHref?: string; readOnly?: boolean; className?: string; footer?: boolean; hidden?: Record<string, string>;
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className={className} noValidate>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Ctx.Provider value={{ state, readOnly }}>
        {state.error && <Notice tone="danger">{state.error}</Notice>}
        {state.ok && <Notice tone="success">{state.ok}</Notice>}
        <fieldset disabled={readOnly} className="min-w-0">{children}</fieldset>
        {state.warnings && state.warnings.length > 0 && (
          <div role="alert" className="mt-6 rounded-[var(--radius-ui)] border border-warning-line bg-warning-soft p-4 text-warning">
            <p className="font-semibold">À vérifier avant d&apos;enregistrer</p>
            <ul className="mt-1 list-disc pl-5 text-[0.92rem]">{state.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            <button name="confirm" value="1" className="btn btn-secondary mt-3 !min-h-10">Enregistrer quand même</button>
          </div>
        )}
        {footer && !readOnly && (
          <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-line pt-5">
            <Submit label={submitLabel} />
            {cancelHref && <Link href={cancelHref} className="btn btn-ghost">Annuler</Link>}
          </div>
        )}
      </Ctx.Provider>
    </form>
  );
}

export function Submit({ label = "Enregistrer", className = "btn btn-primary" }: { label?: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className={className}>{pending ? "Enregistrement…" : label}</button>;
}

export function Notice({ tone, children }: { tone: "danger" | "success" | "warning" | "info"; children: ReactNode }) {
  const cls = { danger: "border-danger/20 bg-danger-soft text-danger", success: "border-success/20 bg-success-soft text-success", warning: "border-warning-line bg-warning-soft text-warning", info: "border-info/15 bg-info-soft text-info" }[tone];
  return <div role={tone === "danger" ? "alert" : "status"} className={`mb-6 rounded-[var(--radius-ui)] border px-4 py-3 text-[0.94rem] ${cls}`}>{children}</div>;
}

function useField(name: string) {
  const { state, readOnly } = useContext(Ctx);
  return { error: state.fieldErrors?.[name], value: state.values?.[name], hasValues: !!state.values, readOnly };
}

function Wrap({ id, label, hint, error, required, children, className = "" }: { id: string; label: string; hint?: string; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}{required && <span className="text-danger" aria-hidden> *</span>}</label>
      <div className="mt-2">{children}</div>
      {error ? <p id={`${id}-e`} className="mt-1.5 text-[0.84rem] font-medium text-danger">{error}</p>
        : hint ? <p id={`${id}-h`} className="mt-1.5 text-[0.84rem] text-ink-3">{hint}</p> : null}
    </div>
  );
}

export function Input({ name, label, hint, required, defaultValue, className, suffix, ...rest }: {
  name: string; label: string; hint?: string; required?: boolean; defaultValue?: string | number | null; className?: string; suffix?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "defaultValue">) {
  const id = useId();
  const f = useField(name);
  const v = f.value ?? (defaultValue == null ? "" : String(defaultValue));
  return (
    <Wrap id={id} label={label} hint={hint} error={f.error} required={required} className={className}>
      <div className="relative">
        <input id={id} name={name} defaultValue={v} key={v} aria-invalid={!!f.error} aria-describedby={f.error ? `${id}-e` : hint ? `${id}-h` : undefined}
          className={`input ${suffix ? "pr-12" : ""} ${rest.inputMode === "decimal" || rest.inputMode === "numeric" ? "num" : ""}`} {...rest} />
        {suffix && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[0.88rem] text-ink-3">{suffix}</span>}
      </div>
    </Wrap>
  );
}

export function Money(props: Parameters<typeof Input>[0]) {
  return <Input inputMode="decimal" autoComplete="off" {...props} />;
}

export function Select({ name, label, hint, required, defaultValue, options, className, placeholder }: {
  name: string; label: string; hint?: string; required?: boolean; defaultValue?: string | null; className?: string; placeholder?: string;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  const f = useField(name);
  const v = f.value ?? defaultValue ?? "";
  return (
    <Wrap id={id} label={label} hint={hint} error={f.error} required={required} className={className}>
      <select id={id} name={name} defaultValue={v} key={v} aria-invalid={!!f.error} className="input appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22><path d=%22M4 6l4 4 4-4%22 fill=%22none%22 stroke=%22%2366706b%22 stroke-width=%221.6%22/></svg>')] bg-[length:16px] bg-[right_0.8rem_center] bg-no-repeat pr-10">
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Wrap>
  );
}

export function Textarea({ name, label, hint, defaultValue, className, rows = 3 }: { name: string; label: string; hint?: string; defaultValue?: string | null; className?: string; rows?: number }) {
  const id = useId();
  const f = useField(name);
  const v = f.value ?? defaultValue ?? "";
  return (
    <Wrap id={id} label={label} hint={hint} error={f.error} className={className}>
      <textarea id={id} name={name} rows={rows} defaultValue={v} key={v} className="input min-h-0 py-2.5" />
    </Wrap>
  );
}

/** Erreur rattachée à un groupe de champs (ex. prix par type de client). */
export function FieldError({ name, className = "" }: { name: string; className?: string }) {
  const f = useField(name);
  return f.error ? <p role="alert" className={`text-[0.86rem] font-medium text-danger ${className}`}>{f.error}</p> : null;
}

/** Case à cocher large (cible ≥ 44 px), libellé + aide. */
export function Check({ name, label, hint, defaultChecked, className = "" }: { name: string; label: string; hint?: string; defaultChecked?: boolean; className?: string }) {
  const f = useField(name);
  const checked = f.hasValues ? f.value === "on" : !!defaultChecked;
  return (
    <label className={`flex min-h-[44px] cursor-pointer items-start gap-3 py-1 ${className}`}>
      <input type="checkbox" name={name} defaultChecked={checked} key={String(checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#155238]" />
      <span>
        <span className="block text-[0.94rem] text-ink">{label}</span>
        {hint && <span className="mt-0.5 block text-[0.84rem] text-ink-3">{hint}</span>}
        {f.error && <span className="mt-0.5 block text-[0.84rem] font-medium text-danger">{f.error}</span>}
      </span>
    </label>
  );
}

/** Choix exclusif présenté en cartes (modes de prix, de consigne…). */
export function Choice({ name, label, options, defaultValue, className = "" }: { name: string; label: string; defaultValue?: string; className?: string; options: { value: string; label: string; hint?: string }[] }) {
  const f = useField(name);
  const v = f.value ?? defaultValue;
  return (
    <fieldset className={className}>
      <legend className="label">{label}</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {options.map((o) => (
          <label key={o.value} className="flex cursor-pointer gap-3 rounded-[var(--radius-ui)] border border-line-strong p-3.5 transition-colors hover:bg-layer-2 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
            <input type="radio" name={name} value={o.value} defaultChecked={v === o.value} key={String(v === o.value)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#155238]" />
            <span><span className="block font-medium">{o.label}</span>{o.hint && <span className="mt-0.5 block text-[0.84rem] text-ink-3">{o.hint}</span>}</span>
          </label>
        ))}
      </div>
      {f.error && <p className="mt-1.5 text-[0.84rem] font-medium text-danger">{f.error}</p>}
    </fieldset>
  );
}

/** Section de formulaire : titre à gauche, champs à droite (sur grand écran). */
export function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-b border-line py-7 first:pt-0 last:border-0 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
      <div>
        <h2 className="text-[1rem] font-semibold">{title}</h2>
        {sub && <p className="mt-1 text-[0.88rem] text-ink-3">{sub}</p>}
      </div>
      <div className="grid max-w-3xl gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/** Petit bouton d'action sur une ligne (désactiver, valider…), relié à une action serveur. */
export function RowAction({ action, hidden, label, tone = "default", confirm }: { action: Action; hidden: Record<string, string>; label: string; tone?: "default" | "danger"; confirm?: string }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="inline" onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className={`btn !min-h-9 !px-3 text-[0.86rem] ${tone === "danger" ? "btn-ghost !text-danger" : "btn-secondary"}`}>{label}</button>
      {state.error && <span role="alert" className="ml-2 text-[0.84rem] text-danger">{state.error}</span>}
    </form>
  );
}
