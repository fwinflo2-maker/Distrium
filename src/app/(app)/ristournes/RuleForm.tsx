"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { computeRebate, METHODS, PERIODS, type Basis, type Method } from "@/lib/rebates";
import type { FormState } from "@/lib/forms";
import { saveRule } from "./actions";

type Opt = { id: string; name: string };
export interface RuleOptions { suppliers: Opt[]; categories: Opt[]; articles: Opt[]; customerTypes: Opt[]; customers: Opt[]; currency: string; decimals: number; today: string }
export interface RuleInitial {
  id: string; name: string; direction: "received" | "granted"; method: Method; basis: Basis; value: number; tiers: { from: number; value: number }[]; tierMode: "whole" | "progressive";
  target: number | null; filters: Record<string, string[]>; period: string; startDate: string; endDate: string | null; upToDate: boolean; minReturnPct: number | null; exclusive: boolean; active: boolean;
}
const FILTERS = [
  ["supplierIds", "Fournisseurs", "suppliers"], ["categoryIds", "Catégories", "categories"], ["articleIds", "Articles", "articles"],
  ["customerTypeIds", "Types de client", "customerTypes"], ["customerIds", "Clients précis", "customers"],
] as const;
const parse = (s: string) => { const v = Number(s.replace(/\s/g, "").replace(",", ".")); return Number.isFinite(v) ? v : 0; };

export default function RuleForm({ o, initial }: { o: RuleOptions; initial?: RuleInitial }) {
  const [state, action] = useActionState<FormState, FormData>(saveRule, {});
  const [f, setF] = useState(() => ({
    name: initial?.name ?? "", direction: initial?.direction ?? ("received" as const), method: initial?.method ?? ("per_unit" as Method), basis: initial?.basis ?? ("quantity" as Basis),
    value: initial?.value ? String(initial.value) : "", target: initial?.target ? String(initial.target) : "", tierMode: initial?.tierMode ?? ("progressive" as const),
    period: initial?.period ?? "monthly", startDate: initial?.startDate ?? o.today, endDate: initial?.endDate ?? "", upToDate: initial?.upToDate ?? false,
    minReturnPct: initial?.minReturnPct ? String(initial.minReturnPct) : "", exclusive: initial?.exclusive ?? false, active: initial?.active ?? true,
  }));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const [tiers, setTiers] = useState(() => (initial?.tiers.length ? initial.tiers : [{ from: 0, value: 0 }]).map((t) => ({ from: String(t.from), value: t.value ? String(t.value) : "" })));
  const [filters, setFilters] = useState<Record<string, string[]>>(() => initial?.filters ?? {});
  const [sim, setSim] = useState("650");
  const basis: Basis = f.method === "per_unit" ? "quantity" : f.method === "percent" ? "amount" : f.basis;
  const tierValues = tiers.map((t) => ({ from: parse(t.from), value: parse(t.value) }));
  const res = computeRebate({ method: f.method, basis, value: parse(f.value), tiers: tierValues, tierMode: f.tierMode, target: parse(f.target) }, { quantity: parse(sim), amountHT: parse(sim) }, o.decimals);
  const num = (v: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(v);
  const money = (v: number) => `${num(v)} ${o.currency === "XAF" ? "F" : o.currency}`;
  const percent = f.method === "percent" || (f.method === "tiers" && basis === "amount");
  const payload = JSON.stringify({
    id: initial?.id ?? null, name: f.name, direction: f.direction, method: f.method, basis, value: parse(f.value), tiers: f.method === "tiers" ? tierValues : [], tierMode: f.tierMode,
    target: f.target ? parse(f.target) : null, period: f.period, startDate: f.startDate, endDate: f.endDate || null, upToDate: f.upToDate,
    minReturnPct: f.minReturnPct ? parse(f.minReturnPct) : null, exclusive: f.exclusive, active: f.active,
    filters: Object.fromEntries(FILTERS.map(([k]) => [k, filters[k] ?? []])),
  });
  const shown = FILTERS.filter(([k]) => f.direction === "granted" || (k !== "customerTypeIds" && k !== "customerIds"));
  const radio = (label: string, on: boolean, onChange: () => void) => <label className="flex items-center gap-2"><input type="radio" checked={on} onChange={onChange} className="h-4 w-4" />{label}</label>;

  return (
    <form action={action} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <input type="hidden" name="payload" value={payload} />
      <div className="min-w-0 space-y-6">
        <section className="panel grid gap-4 p-5 md:grid-cols-2">
          <label className="block md:col-span-2"><span className="label">Nom de la règle *</span><input value={f.name} onChange={(e) => set("name", e.target.value)} className="input mt-2" /></label>
          <fieldset className="space-y-1.5"><legend className="label mb-2">Sens *</legend>
            {radio("Reçue du brasseur (sur les achats)", f.direction === "received", () => set("direction", "received" as typeof f.direction))}
            {radio("Accordée au client (sur les ventes)", f.direction === "granted", () => set("direction", "granted" as typeof f.direction))}
          </fieldset>
          <label className="block"><span className="label">Méthode *</span><select value={f.method} onChange={(e) => set("method", e.target.value as Method)} className="input mt-2">{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          {(f.method === "tiers" || f.method === "target") && <label className="block"><span className="label">Base *</span><select value={f.basis} onChange={(e) => set("basis", e.target.value as Basis)} className="input mt-2"><option value="quantity">Casiers</option><option value="amount">Chiffre d&apos;affaires HT</option></select></label>}
          {f.method !== "tiers" && <label className="block"><span className="label">{f.method === "per_unit" ? "Montant par casier" : f.method === "percent" ? "Taux (%)" : "Prime"} *</span><input inputMode="decimal" value={f.value} onChange={(e) => set("value", e.target.value)} className="input num mt-2" /></label>}
          {f.method === "target" && <label className="block"><span className="label">Objectif ({basis === "amount" ? "CA HT" : "casiers"}) *</span><input inputMode="decimal" value={f.target} onChange={(e) => set("target", e.target.value)} className="input num mt-2" /></label>}
          {f.method === "tiers" && (
            <div className="md:col-span-2">
              <span className="label">Paliers *</span>
              <div className="mt-2 space-y-2">{tiers.map((t, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 text-[0.92rem]">
                  <span>À partir de</span><input inputMode="decimal" value={t.from} onChange={(e) => setTiers(tiers.map((x, j) => j === i ? { ...x, from: e.target.value } : x))} aria-label={`Seuil du palier ${i + 1}`} className="input num !min-h-10 w-28" />
                  <span>{basis === "amount" ? "F de CA → taux %" : "casiers → montant par casier"}</span><input inputMode="decimal" value={t.value} onChange={(e) => setTiers(tiers.map((x, j) => j === i ? { ...x, value: e.target.value } : x))} aria-label={`Valeur du palier ${i + 1}`} className="input num !min-h-10 w-28" />
                  {tiers.length > 1 && <button type="button" onClick={() => setTiers(tiers.filter((_, j) => j !== i))} className="btn btn-ghost !min-h-9">Retirer</button>}
                </div>))}</div>
              <button type="button" onClick={() => setTiers([...tiers, { from: "", value: "" }])} className="btn btn-secondary mt-2 !min-h-9">Ajouter un palier</button>
              <fieldset className="mt-4 space-y-1.5 text-[0.92rem]"><legend className="label mb-2">Mode des paliers</legend>
                {radio("Par tranche : chaque tranche à sa valeur", f.tierMode === "progressive", () => set("tierMode", "progressive" as typeof f.tierMode))}
                {radio("Tout le volume à la valeur du palier atteint", f.tierMode === "whole", () => set("tierMode", "whole" as typeof f.tierMode))}
              </fieldset>
            </div>
          )}
          <label className="block"><span className="label">Périodicité *</span><select value={f.period} onChange={(e) => set("period", e.target.value)} className="input mt-2">{Object.entries(PERIODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="label">Début *</span><input type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} className="input mt-2" /></label>
            <label className="block"><span className="label">Fin</span><input type="date" value={f.endDate} onChange={(e) => set("endDate", e.target.value)} className="input mt-2" /></label>
          </div>
        </section>
        <section className="panel p-5">
          <h2 className="font-semibold">Filtres</h2>
          <p className="mb-3 text-[0.86rem] text-ink-3">Rien de sélectionné : la règle porte sur tout. Maintenez Ctrl pour choisir plusieurs valeurs.</p>
          <div className="grid gap-4 md:grid-cols-3">{shown.map(([k, label, key]) => (
            <label key={k} className="block"><span className="label">{label}</span>
              <select multiple value={filters[k] ?? []} onChange={(e) => setFilters({ ...filters, [k]: [...e.target.selectedOptions].map((x) => x.value) })} className="input mt-2 !h-32 py-2">{o[key].map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            </label>))}</div>
        </section>
        <section className="panel space-y-3 p-5 text-[0.92rem]">
          {f.direction === "granted" && <>
            <label className="flex items-center gap-2"><input type="checkbox" checked={f.upToDate} onChange={(e) => set("upToDate", e.target.checked)} className="h-4 w-4" />Seulement si le client est à jour de ses paiements</label>
            <label className="flex flex-wrap items-center gap-2">Vides rendus à au moins <input inputMode="decimal" value={f.minReturnPct} onChange={(e) => set("minReturnPct", e.target.value)} placeholder="—" className="input num !min-h-9 w-20" /> %</label>
          </>}
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.exclusive} onChange={(e) => set("exclusive", e.target.checked)} className="h-4 w-4" />Exclusive : les lignes qu&apos;elle couvre ne comptent pour aucune autre règle</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} className="h-4 w-4" />Règle active</label>
        </section>
      </div>
      <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
        <div className="panel p-5">
          <h2 className="font-semibold">Simulateur</h2>
          <label className="mt-3 block"><span className="label">{basis === "amount" ? "Avec un CA HT de" : "Avec ce nombre de casiers"}</span><input inputMode="decimal" value={sim} onChange={(e) => setSim(e.target.value)} className="input num mt-2" /></label>
          <p className="mt-4 text-[0.86rem] text-ink-3">Cette règle donne</p>
          <p className="figure num mt-1">{money(res.amount)}</p>
          <ul className="mt-3 space-y-1 text-[0.86rem] text-ink-2">{res.lines.map((l, i) => <li key={i} className="flex justify-between gap-2"><span>{num(l.base)} × {percent ? `${num(l.value)} %` : money(l.value)}</span><span className="num">{money(l.amount)}</span></li>)}</ul>
          {res.progress != null && <p className="mt-2 text-[0.86rem] text-ink-2">Objectif atteint à {num(res.progress)} %.</p>}
        </div>
        <div className="panel grid gap-2 p-5">
          {state.error && <p role="alert" className="rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.88rem] text-danger">{state.error}</p>}
          <Go />
          <Link href="/ristournes/regles" className="btn btn-ghost">Annuler</Link>
        </div>
      </aside>
    </form>
  );
}
function Go() { const { pending } = useFormStatus(); return <button disabled={pending} className="btn btn-primary">{pending ? "Enregistrement…" : "Enregistrer la règle"}</button>; }
