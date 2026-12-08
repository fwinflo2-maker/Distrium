"use client";
import { useState, useTransition, type ReactNode } from "react";
import { COUNTRIES, DISCLAIMER, getCountry } from "@/lib/countries";
import { DEFAULT_CATEGORIES, PACKAGING_PRESETS, defaultsFor } from "@/lib/setup";
import { completeSetup } from "./actions";

const STEPS = ["Pays", "Entreprise", "Fiscalité", "Prix", "Emballages", "Ristournes", "Fournisseurs", "Dépôt et administrateur"];
type Kind = "PER_UNIT" | "PERCENT";

interface State {
  country: string;
  company: { legalName: string; shortName: string; taxId: string; tradeRegister: string; address: string; phone: string };
  tax: { vatRate: string; vatOnWholesale: boolean; pricesIncludeVat: boolean; excises: Record<string, { kind: Kind; value: string }> };
  priceMode: "FREE" | "CONTROLLED" | "REGULATED";
  packaging: { depositMode: "CASH" | "EXCHANGE" | "LOAN"; depositInInvoice: boolean; presets: Record<string, { on: boolean; price: string }> };
  rebates: { enabled: boolean; rules: string[] };
  suppliers: string[];
  extraSupplier: string;
  depot: { name: string; adminName: string; newPassword: string; confirm: string };
}

function initial(code: string, prev?: State): State {
  const d = defaultsFor(code);
  return {
    country: code,
    company: prev?.company ?? { legalName: "", shortName: "", taxId: "", tradeRegister: "", address: "", phone: "" },
    tax: { vatRate: prev?.tax.vatRate ?? "", vatOnWholesale: d.tax.vatOnWholesale, pricesIncludeVat: d.tax.pricesIncludeVat, excises: prev?.tax.excises ?? {} },
    priceMode: d.priceMode,
    packaging: {
      depositMode: d.packaging.depositMode, depositInInvoice: d.packaging.depositInInvoice,
      presets: Object.fromEntries(PACKAGING_PRESETS.map((p, i) => [p.code, prev?.packaging.presets[p.code] ?? { on: i < 4, price: "" }])),
    },
    rebates: d.rebates,
    suppliers: d.suppliers,
    extraSupplier: "",
    depot: prev?.depot ?? { name: "", adminName: "", newPassword: "", confirm: "" },
  };
}

const num = (v: string) => Number(v.replace(/\s/g, "").replace(",", ".") || "0");

export default function Wizard({ adminName, companyName }: { adminName: string; companyName: string }) {
  const [step, setStep] = useState(0);
  const [st, setSt] = useState<State>(() => {
    const s = initial("CG");
    s.company.legalName = companyName;
    s.depot.adminName = adminName;
    return s;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const country = getCountry(st.country);
  const set = <K extends keyof State>(k: K, v: Partial<State[K]> | State[K]) => setSt((s) => ({ ...s, [k]: typeof v === "object" && !Array.isArray(v) ? { ...(s[k] as object), ...v } : v }));

  // contrôles locaux de l'étape avant de passer à la suivante
  const check = (i: number): Record<string, string> => {
    const e: Record<string, string> = {};
    if (i === 1 && st.company.legalName.trim().length < 2) e["company.legalName"] = "Saisissez la raison sociale.";
    if (i === 2) {
      const v = st.tax.vatRate.trim();
      if (!v) e["tax.vatRate"] = "Saisissez le taux de TVA : il n'est jamais prérempli.";
      else if (Number.isNaN(num(v)) || num(v) < 0 || num(v) > 100) e["tax.vatRate"] = "Taux entre 0 et 100 %.";
    }
    if (i === 7) {
      if (st.depot.name.trim().length < 2) e["depot.name"] = "Saisissez le nom du premier dépôt.";
      if (st.depot.adminName.trim().length < 2) e["depot.adminName"] = "Saisissez le nom de l'administrateur.";
      if (st.depot.newPassword && st.depot.newPassword.length < 8) e["depot.newPassword"] = "Au moins 8 caractères, ou laissez vide.";
      if (st.depot.newPassword !== st.depot.confirm) e["depot.confirm"] = "Les deux mots de passe ne correspondent pas.";
    }
    return e;
  };
  const stepOf = (key: string) => ({ country: 0, company: 1, tax: 2, priceMode: 3, packaging: 4, rebates: 5, suppliers: 6, depot: 7 } as Record<string, number>)[key.split(".")[0]] ?? 0;

  const next = () => {
    const e = check(step);
    setErrors(e);
    if (Object.keys(e).length) return;
    if (step < STEPS.length - 1) { setStep(step + 1); window.scrollTo({ top: 0 }); return; }
    setError(null);
    start(async () => {
      const payload = {
        country: st.country, company: st.company,
        tax: { vatRate: st.tax.vatRate.replace(",", "."), vatOnWholesale: st.tax.vatOnWholesale, pricesIncludeVat: st.tax.pricesIncludeVat,
          excises: Object.entries(st.tax.excises).filter(([, x]) => x.value.trim()).map(([category, x]) => ({ category, kind: x.kind, value: num(x.value) })) },
        priceMode: st.priceMode,
        packaging: { depositMode: st.packaging.depositMode, depositInInvoice: st.packaging.depositInInvoice,
          presets: Object.entries(st.packaging.presets).filter(([, x]) => x.on).map(([code, x]) => ({ code, depositPrice: num(x.price) })) },
        rebates: st.rebates, suppliers: st.suppliers, depot: { name: st.depot.name, adminName: st.depot.adminName, newPassword: st.depot.newPassword },
      };
      const r = await completeSetup(payload);
      if (r?.error) {
        setError(r.error);
        setErrors(r.fieldErrors ?? {});
        const first = Object.keys(r.fieldErrors ?? {})[0];
        if (first) setStep(stepOf(first));
      }
    });
  };

  return (
    <div className="grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)]">
      <ol className="hidden space-y-1 lg:block" aria-label="Étapes">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" disabled={i > step} onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined}
              className={`flex min-h-[40px] w-full items-center gap-3 rounded-[var(--radius-ui)] px-3 text-left text-[0.92rem] transition-colors ${i === step ? "bg-layer font-medium text-ink shadow-[var(--shadow-raised)]" : i < step ? "text-ink-2 hover:bg-black/[0.04]" : "text-ink-3"}`}>
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[0.75rem] font-semibold ${i < step ? "bg-brand text-white" : i === step ? "bg-ink text-white" : "bg-black/[0.06]"}`}>
                {i < step ? <svg viewBox="0 0 16 16" className="h-3 w-3" aria-hidden><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg> : i + 1}
              </span>
              {s}
            </button>
          </li>
        ))}
      </ol>

      <div className="min-w-0 rounded-[var(--radius-sheet)] bg-layer p-6 shadow-[var(--shadow-sheet)] sm:p-9">
        <p className="text-ink-3">Étape {step + 1} sur {STEPS.length}</p>
        <h1 className="mt-1 text-[1.75rem] font-semibold tracking-[-0.03em]">{STEPS[step]}</h1>
        <p className="mt-4 rounded-[var(--radius-ui)] bg-warning-soft px-4 py-3 text-[0.9rem] text-warning">{DISCLAIMER}</p>
        {error && <p role="alert" className="mt-4 rounded-[var(--radius-ui)] border border-danger/20 bg-danger-soft px-4 py-3 text-danger">{error}</p>}

        <div className="mt-7">
          {step === 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {COUNTRIES.map((c) => (
                <label key={c.code} className="flex cursor-pointer gap-3 rounded-[var(--radius-ui)] border border-line-strong p-4 transition-colors hover:bg-layer-2 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                  <input type="radio" name="country" checked={st.country === c.code} onChange={() => setSt((s) => initial(c.code, s))} className="mt-1 h-4 w-4 accent-[#155238]" />
                  <span>
                    <span className="block font-medium">{c.name}</span>
                    <span className="mt-0.5 block text-[0.86rem] text-ink-3">{c.currency}{c.secondaryCurrency ? ` + ${c.secondaryCurrency}` : ""} · prix {c.priceMode === "REGULATED" ? "homologués" : c.priceMode === "CONTROLLED" ? "encadrés" : "libres"} · ristournes {c.rebatesEnabled ? "activées" : "désactivées"}</span>
                  </span>
                </label>
              ))}
            </div>
          )}

          {step === 1 && (
            <Grid>
              <F label="Raison sociale" req err={errors["company.legalName"]} wide><input className="input" value={st.company.legalName} onChange={(e) => set("company", { legalName: e.target.value })} autoFocus /></F>
              <F label="Sigle ou nom commercial"><input className="input" value={st.company.shortName} onChange={(e) => set("company", { shortName: e.target.value })} /></F>
              <F label={country.taxIdLabel}><input className="input" value={st.company.taxId} onChange={(e) => set("company", { taxId: e.target.value })} /></F>
              <F label={country.tradeRegisterLabel}><input className="input" value={st.company.tradeRegister} onChange={(e) => set("company", { tradeRegister: e.target.value })} /></F>
              <F label="Téléphone"><input className="input" type="tel" placeholder={`${country.phonePrefix} …`} value={st.company.phone} onChange={(e) => set("company", { phone: e.target.value })} /></F>
              <F label="Adresse" wide><input className="input" value={st.company.address} onChange={(e) => set("company", { address: e.target.value })} /></F>
            </Grid>
          )}

          {step === 2 && (
            <>
              <Grid>
                <F label="Taux de TVA" req err={errors["tax.vatRate"]} hint="Champ obligatoire : saisissez le taux légal de votre pays.">
                  <div className="relative"><input className="input num pr-10" inputMode="decimal" placeholder="Ex. 18" value={st.tax.vatRate} onChange={(e) => set("tax", { vatRate: e.target.value })} autoFocus /><span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-3">%</span></div>
                </F>
                <div />
                <Toggle checked={st.tax.pricesIncludeVat} onChange={(v) => set("tax", { pricesIncludeVat: v })} label="Prix saisis TTC" hint="Sinon, les prix du catalogue sont hors taxes." />
                <Toggle checked={st.tax.vatOnWholesale} onChange={(v) => set("tax", { vatOnWholesale: v })} label="TVA sur les ventes en gros" hint={country.vatOnWholesale ? undefined : "Exonération prévue par la loi de votre pays."} />
              </Grid>
              <h2 className="mt-8 font-semibold">Accises par catégorie</h2>
              <p className="mt-1 text-[0.88rem] text-ink-3">Facultatif : laissez vide les catégories sans accises. Modifiable ensuite dans Paramètres › Fiscalité.</p>
              <div className="mt-4 divide-y divide-line rounded-[var(--radius-ui)] border border-line">
                {DEFAULT_CATEGORIES.map((cat) => {
                  const x = st.tax.excises[cat] ?? { kind: "PERCENT" as Kind, value: "" };
                  const upd = (p: Partial<typeof x>) => set("tax", { excises: { ...st.tax.excises, [cat]: { ...x, ...p } } });
                  return (
                    <div key={cat} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                      <span className="min-w-[9rem] flex-1">{cat}</span>
                      <select aria-label={`Calcul des accises ${cat}`} className="input !min-h-10 !w-auto" value={x.kind} onChange={(e) => upd({ kind: e.target.value as Kind })}>
                        <option value="PERCENT">% du HT</option><option value="PER_UNIT">par casier</option>
                      </select>
                      <input aria-label={`Accises ${cat}`} className="input num !min-h-10 !w-32" inputMode="decimal" placeholder="—" value={x.value} onChange={(e) => upd({ value: e.target.value })} />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {step === 3 && (
            <Radios value={st.priceMode} onChange={(v) => set("priceMode", v as State["priceMode"])} options={[
              { value: "FREE", label: "Prix libres", hint: "Chaque dépôt fixe ses prix." },
              { value: "CONTROLLED", label: "Prix encadrés", hint: "Prix conseillés par le brasseur, à titre indicatif." },
              { value: "REGULATED", label: "Prix homologués", hint: "Prix fixés par l'État : aucune vente au-dessus, prix homologué obligatoire sur chaque article." },
            ]} />
          )}

          {step === 4 && (
            <>
              <Radios value={st.packaging.depositMode} onChange={(v) => set("packaging", { depositMode: v as State["packaging"]["depositMode"] })} options={[
                { value: "CASH", label: "Caution payée", hint: "Le client paie une caution, remboursée au retour du vide." },
                { value: "EXCHANGE", label: "Échange plein / vide", hint: "Un vide rendu pour chaque plein acheté." },
                { value: "LOAN", label: "Prêt du brasseur", hint: "Les emballages restent propriété du brasseur." },
              ]} />
              <div className="mt-4"><Toggle checked={st.packaging.depositInInvoice} onChange={(v) => set("packaging", { depositInInvoice: v })} label="Caution portée sur la facture" /></div>
              <h2 className="mt-8 font-semibold">Emballages types</h2>
              <p className="mt-1 text-[0.88rem] text-ink-3">Cochez ceux que vous utilisez et indiquez leur caution.</p>
              <div className="mt-4 divide-y divide-line rounded-[var(--radius-ui)] border border-line">
                {PACKAGING_PRESETS.map((p) => {
                  const x = st.packaging.presets[p.code];
                  const upd = (q: Partial<typeof x>) => set("packaging", { presets: { ...st.packaging.presets, [p.code]: { ...x, ...q } } });
                  return (
                    <div key={p.code} className="flex flex-wrap items-center gap-3 px-4 py-2">
                      <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-3">
                        <input type="checkbox" checked={x.on} onChange={(e) => upd({ on: e.target.checked })} className="h-5 w-5 accent-[#155238]" />
                        <span>{p.name} <span className="font-mono text-[0.8rem] text-ink-3">{p.code}</span></span>
                      </label>
                      <div className="relative">
                        <input aria-label={`Caution ${p.name}`} disabled={!x.on} className="input num !min-h-10 !w-36 pr-8" inputMode="decimal" placeholder="Caution" value={x.price} onChange={(e) => upd({ price: e.target.value })} />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[0.86rem] text-ink-3">{country.currency === "XAF" ? "F" : country.currency}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {step === 5 && (
            <>
              <Toggle checked={st.rebates.enabled} onChange={(v) => set("rebates", { enabled: v })} label="Activer les ristournes" hint="Ristournes reçues des brasseurs et accordées à vos clients." />
              {st.rebates.enabled && (
                country.suggestedRebateRules.length ? (
                  <div className="mt-6">
                    <h2 className="font-semibold">Règles suggérées pour {country.name}</h2>
                    <p className="mt-1 text-[0.88rem] text-ink-3">Créées inactives : vous saisirez les montants dans Ristournes avant de les activer.</p>
                    <div className="mt-3 space-y-2">
                      {country.suggestedRebateRules.map((r) => (
                        <Toggle key={r.name} checked={st.rebates.rules.includes(r.name)} label={r.name}
                          hint={`${r.direction === "received" ? "Reçue du brasseur" : "Accordée aux clients"} · ${{ per_unit: "montant par casier", percent: "pourcentage", tiers: "paliers", target: "prime sur objectif" }[r.method]} · ${{ operation: "à chaque opération", monthly: "mensuelle", quarterly: "trimestrielle", yearly: "annuelle" }[r.period]}`}
                          onChange={(v) => set("rebates", { rules: v ? [...st.rebates.rules, r.name] : st.rebates.rules.filter((x) => x !== r.name) })} />
                      ))}
                    </div>
                  </div>
                ) : <p className="mt-6 text-ink-3">Aucune règle suggérée pour ce pays : vous créerez les vôtres dans le menu Ristournes.</p>
              )}
            </>
          )}

          {step === 6 && (
            <>
              <p className="text-ink-2">{country.suggestedSuppliers.length ? `Brasseurs proposés pour ${country.name} :` : "Aucun brasseur proposé pour ce pays : ajoutez les vôtres."}</p>
              <div className="mt-4 space-y-1">
                {[...new Set([...country.suggestedSuppliers, ...st.suppliers])].map((name) => (
                  <Toggle key={name} checked={st.suppliers.includes(name)} label={name}
                    onChange={(v) => set("suppliers", v ? [...st.suppliers, name] : st.suppliers.filter((x) => x !== name))} />
                ))}
              </div>
              <div className="mt-5 flex max-w-md gap-2">
                <input className="input" placeholder="Autre fournisseur" aria-label="Nom d'un autre fournisseur" value={st.extraSupplier}
                  onChange={(e) => set("extraSupplier", e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const v = st.extraSupplier.trim(); if (v) setSt((s) => ({ ...s, suppliers: [...new Set([...s.suppliers, v])], extraSupplier: "" })); } }} />
                <button type="button" className="btn btn-secondary" onClick={() => { const v = st.extraSupplier.trim(); if (v) setSt((s) => ({ ...s, suppliers: [...new Set([...s.suppliers, v])], extraSupplier: "" })); }}>Ajouter</button>
              </div>
            </>
          )}

          {step === 7 && (
            <Grid>
              <F label="Nom du premier dépôt" req err={errors["depot.name"]} wide><input className="input" placeholder="Brazzaville Poto-Poto" value={st.depot.name} onChange={(e) => set("depot", { name: e.target.value })} autoFocus /></F>
              <F label="Nom de l'administrateur" req err={errors["depot.adminName"]} wide><input className="input" value={st.depot.adminName} onChange={(e) => set("depot", { adminName: e.target.value })} /></F>
              <F label="Nouveau mot de passe" err={errors["depot.newPassword"]} hint="Facultatif : remplace le mot de passe reçu à l'ouverture du compte."><input className="input" type="password" autoComplete="new-password" value={st.depot.newPassword} onChange={(e) => set("depot", { newPassword: e.target.value })} /></F>
              <F label="Confirmer le mot de passe" err={errors["depot.confirm"]}><input className="input" type="password" autoComplete="new-password" value={st.depot.confirm} onChange={(e) => set("depot", { confirm: e.target.value })} /></F>
            </Grid>
          )}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-2 border-t border-line pt-6">
          <button type="button" onClick={next} disabled={pending} className="btn btn-primary">
            {step === STEPS.length - 1 ? (pending ? "Installation…" : "Terminer l'installation") : "Continuer"}
          </button>
          {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="btn btn-ghost">Retour</button>}
          <span className="ml-auto text-[0.86rem] text-ink-3">Tout reste modifiable ensuite dans Paramètres.</span>
        </div>
      </div>
    </div>
  );
}

function Grid({ children }: { children: ReactNode }) { return <div className="grid max-w-2xl gap-5 sm:grid-cols-2">{children}</div>; }

function F({ label, req, err, hint, wide, children }: { label: string; req?: boolean; err?: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="label">{label}{req && <span className="text-danger" aria-hidden> *</span>}</span>
      <div className="mt-2 [&_.input]:aria-[invalid=true]:border-danger" aria-invalid={!!err}>{children}</div>
      {err ? <span role="alert" className="mt-1.5 block text-[0.84rem] font-medium text-danger">{err}</span> : hint ? <span className="mt-1.5 block text-[0.84rem] text-ink-3">{hint}</span> : null}
    </label>
  );
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-start gap-3 py-1">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#155238]" />
      <span><span className="block">{label}</span>{hint && <span className="mt-0.5 block text-[0.84rem] text-ink-3">{hint}</span>}</span>
    </label>
  );
}

function Radios({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string; hint: string }[] }) {
  return (
    <div className="grid gap-3">
      {options.map((o) => (
        <label key={o.value} className="flex cursor-pointer gap-3 rounded-[var(--radius-ui)] border border-line-strong p-4 transition-colors hover:bg-layer-2 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
          <input type="radio" checked={value === o.value} onChange={() => onChange(o.value)} className="mt-1 h-4 w-4 accent-[#155238]" />
          <span><span className="block font-medium">{o.label}</span><span className="mt-0.5 block text-[0.88rem] text-ink-3">{o.hint}</span></span>
        </label>
      ))}
    </div>
  );
}
