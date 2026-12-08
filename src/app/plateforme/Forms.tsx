"use client";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { addAccount, changeOwnPassword, createCompany, platformLogin, resetAccountPassword, saveSubscription, grantDays, recordPayment, savePlan, saveSettings, saveSite, setLock, type PlatformState } from "./actions";
import { ROLE_LABEL } from "@/lib/permissions";
import { companyCodeFromName } from "@/lib/companyCode";

function Submit({ children, className = "btn btn-primary" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className={className}>{children}</button>;
}
function Message({ s }: { s: PlatformState }) {
  if (s.error) return <p role="alert" className="rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.9rem] text-danger">{s.error}</p>;
  if (s.ok) return <p role="status" className="rounded-[var(--radius-ui)] bg-success-soft p-3 text-[0.9rem] text-success">{s.ok}</p>;
  return null;
}
const field = (label: string, name: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
  <label className="block"><span className="label">{label}</span><input name={name} className="input mt-2" {...props} /></label>
);

export function PlatformLoginForm() {
  const [s, action] = useActionState<PlatformState, FormData>(platformLogin, {});
  return (
    <form action={action} className="space-y-4">
      <Message s={s} />
      {field("Identifiant", "login", { autoComplete: "username", required: true })}
      {field("Mot de passe", "password", { type: "password", autoComplete: "current-password", required: true })}
      <Submit className="btn btn-primary w-full">Ouvrir la console</Submit>
    </form>
  );
}

export function SubscriptionForm({ t }: { t: { id: string; status: string; maxDepots: number; maxUsers: number; endsAt: string; isTrial: boolean; contactPhone: string } }) {
  const [s, action] = useActionState<PlatformState, FormData>(saveSubscription, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={t.id} />
      <label className="block"><span className="label block">Statut</span><select name="status" defaultValue={t.status} className="input mt-2 !w-auto"><option value="ACTIVE">Actif</option><option value="READ_ONLY">Lecture seule</option><option value="SUSPENDED">Verrouillé</option></select></label>
      <label className="block"><span className="label block">Échéance (dernier jour)</span><input type="date" name="endsAt" defaultValue={t.endsAt} className="input mt-2 !w-auto" /></label>
      <label className="block"><span className="label block">Dépôts</span><input type="number" name="maxDepots" min={1} defaultValue={t.maxDepots} className="input mt-2 !w-24" /></label>
      <label className="block"><span className="label block">Utilisateurs</span><input type="number" name="maxUsers" min={1} defaultValue={t.maxUsers} className="input mt-2 !w-24" /></label>
      <label className="block"><span className="label block">Téléphone du client</span><input name="contactPhone" defaultValue={t.contactPhone} placeholder="+242 06 000 00 00" className="input mt-2 !w-48" /></label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="isTrial" defaultChecked={t.isTrial} /> Période d&apos;essai</label>
      <Submit className="btn btn-secondary">Enregistrer</Submit>
      <div className="w-full"><Message s={s} /></div>
    </form>
  );
}

// Sans les caractères qui se confondent à la recopie (0 O, 1 l I).
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%*?-";
const randomPassword = () => Array.from(crypto.getRandomValues(new Uint32Array(16)), (n) => ALPHABET[n % ALPHABET.length]).join("");

/** Mot de passe saisi ou généré ; visible pour pouvoir le transmettre à la personne. */
function PasswordField({ label = "Mot de passe provisoire" }: { label?: string }) {
  const [value, setValue] = useState("");
  return (
    <div>
      <label className="block"><span className="label block">{label}</span><input name="password" value={value} onChange={(e) => setValue(e.target.value)} required minLength={10} autoComplete="off" spellCheck={false} className="input mt-2 font-mono" /></label>
      <button type="button" onClick={() => setValue(randomPassword())} className="btn btn-ghost !min-h-9 !px-0">Générer un mot de passe fort</button>
    </div>
  );
}

export function CompanyForm({ plans, trialDays }: { plans: PlanOption[]; trialDays: number }) {
  const [s, action] = useActionState<PlatformState, FormData>(createCompany, {});
  const [start, setStart] = useState("trial");
  const [planId, setPlanId] = useState("");
  const [name, setName] = useState("");
  const autoCode = companyCodeFromName(name);
  return (
    <form action={action} onReset={() => setName("")} className="grid gap-4 md:grid-cols-2">
      <h3 className="font-medium md:col-span-2">L&apos;entreprise</h3>
      {field("Nom de l'entreprise", "name", { required: true, value: name, onChange: (e) => setName(e.target.value) })}
      <div>
        {field("Code entreprise (automatique)", "code", { placeholder: autoCode || "D'après le nom", maxLength: 12, autoCapitalize: "characters" })}
        <span className="mt-1.5 block text-[0.84rem] text-ink-3">{autoCode ? `Laissé vide, le code sera « ${autoCode} » (suivi d'un chiffre s'il est déjà pris).` : "Tiré des initiales du nom. Vous pouvez en saisir un autre."}</span>
      </div>
      {field("Téléphone du client (relances)", "contactPhone", { placeholder: "+242 06 000 00 00" })}
      <label className="block"><span className="label block">Démarrage</span><select name="start" value={start} onChange={(e) => setStart(e.target.value)} className="input mt-2"><option value="trial">Essai gratuit de {trialDays} jours</option><option value="paid">Abonnement</option></select></label>
      <label className="block"><span className="label block">Formule</span><select name="planId" value={planId} onChange={(e) => setPlanId(e.target.value)} className="input mt-2"><option value="">Sur mesure</option>{plans.map((x) => <option key={x.id} value={x.id}>{planLabel(x)}</option>)}</select></label>
      <div className={start === "paid" ? "" : "hidden"}>{field("Durée de l'abonnement (mois)", "months", { type: "number", min: 1, max: 36, defaultValue: 1 })}</div>
      <div className={`grid grid-cols-2 gap-3 md:col-span-2 ${planId ? "hidden" : ""}`}>
        {field("Dépôts autorisés", "maxDepots", { type: "number", min: 1, defaultValue: 2 })}
        {field("Utilisateurs autorisés", "maxUsers", { type: "number", min: 1, defaultValue: 10 })}
      </div>
      <h3 className="font-medium md:col-span-2">Son administrateur</h3>
      {field("Nom de l'administrateur", "adminName", { required: true })}
      {field("Identifiant de connexion", "adminLogin", { required: true, defaultValue: "admin", autoCapitalize: "none" })}
      <PasswordField />
      <div className="space-y-3 md:col-span-2"><Message s={s} /><Submit>Créer l&apos;entreprise et son administrateur</Submit></div>
    </form>
  );
}

export function AccountForm({ tenantId }: { tenantId: string }) {
  const [s, action] = useActionState<PlatformState, FormData>(addAccount, {});
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="tenantId" value={tenantId} />
      {field("Nom", "name", { required: true })}
      {field("Identifiant", "login", { required: true, autoCapitalize: "none" })}
      <label className="block"><span className="label block">Profil</span><select name="role" defaultValue="ADMIN" className="input mt-2">{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <PasswordField />
      <div className="space-y-3 md:col-span-2"><Message s={s} /><Submit className="btn btn-secondary">Ajouter le compte</Submit></div>
    </form>
  );
}

export function ResetForm({ userId, login }: { userId: string; login: string }) {
  const [s, action] = useActionState<PlatformState, FormData>(resetAccountPassword, {});
  return (
    <form action={action} className="mt-2 space-y-2">
      <input type="hidden" name="userId" value={userId} />
      <PasswordField label={`Nouveau mot de passe de ${login}`} />
      <Message s={s} />
      <Submit className="btn btn-secondary !min-h-9">Enregistrer</Submit>
    </form>
  );
}

export function OwnPasswordForm() {
  const [s, action] = useActionState<PlatformState, FormData>(changeOwnPassword, {});
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      {field("Mot de passe actuel", "current", { type: "password", required: true, autoComplete: "current-password" })}
      {field("Nouveau mot de passe (14 caractères minimum)", "next", { type: "password", required: true, minLength: 14, autoComplete: "new-password" })}
      <div className="space-y-3 md:col-span-2"><Message s={s} /><Submit className="btn btn-secondary">Changer mon mot de passe</Submit></div>
    </form>
  );
}

export interface PlanOption { id: string; name: string; monthlyPrice: number; maxDepots: number; maxUsers: number }
const cfa = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n)} F CFA`;
const planLabel = (p: PlanOption) => `${p.name} : ${cfa(p.monthlyPrice)} par mois`;

export function PaymentForm({ tenantId, plans, current }: { tenantId: string; plans: PlanOption[]; current: string }) {
  const [s, action] = useActionState<PlatformState, FormData>(recordPayment, {});
  const initial = plans.find((p) => p.name === current);
  const [planId, setPlanId] = useState(initial?.id ?? "");
  const [months, setMonths] = useState(1);
  const [typed, setTyped] = useState<string | null>(null);
  const plan = plans.find((p) => p.id === planId);
  const amount = typed ?? (plan ? String(plan.monthlyPrice * months) : "");
  return (
    <form action={action} className="grid gap-3 md:grid-cols-3">
      <input type="hidden" name="tenantId" value={tenantId} />
      <label className="block"><span className="label block">Formule</span><select name="planId" value={planId} onChange={(e) => { setPlanId(e.target.value); setTyped(null); }} className="input mt-2"><option value="">Sur mesure</option>{plans.map((p) => <option key={p.id} value={p.id}>{planLabel(p)}</option>)}</select></label>
      <label className="block"><span className="label block">Mois ajoutés</span><input type="number" name="months" min={0} max={36} value={months} onChange={(e) => { setMonths(Number(e.target.value)); setTyped(null); }} className="input mt-2" /></label>
      <label className="block"><span className="label block">Montant reçu (F CFA)</span><input type="number" name="amount" min={0} required value={amount} onChange={(e) => setTyped(e.target.value)} className="input mt-2" /></label>
      <label className="block"><span className="label block">Moyen</span><select name="method" defaultValue="mobile_money" className="input mt-2"><option value="mobile_money">Mobile Money</option><option value="cash">Espèces</option><option value="transfer">Virement</option><option value="cheque">Chèque</option></select></label>
      {field("Référence (facultatif)", "reference")}
      <div className="flex items-end"><Submit>Enregistrer le paiement</Submit></div>
      <div className="md:col-span-3"><Message s={s} /></div>
    </form>
  );
}

export function GrantForm({ tenantId, trial }: { tenantId: string; trial: boolean }) {
  const [s, action] = useActionState<PlatformState, FormData>(grantDays, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="tenantId" value={tenantId} />
      <label className="block"><span className="label block">Jours en plus</span><input type="number" name="days" min={1} max={90} defaultValue={7} className="input mt-2 !w-24" /></label>
      <Submit className="btn btn-secondary">{trial ? "Prolonger l'essai" : "Accorder un délai"}</Submit>
      <div className="w-full"><Message s={s} /></div>
    </form>
  );
}

export function LockForm({ tenantId, locked }: { tenantId: string; locked: boolean }) {
  const [s, action] = useActionState<PlatformState, FormData>(setLock, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-3" onSubmit={(e) => { if (!locked && !window.confirm("Verrouiller ce compte ? Plus personne dans l'entreprise ne pourra l'utiliser.")) e.preventDefault(); }}>
      <input type="hidden" name="tenantId" value={tenantId} />
      <input type="hidden" name="lock" value={locked ? "0" : "1"} />
      {!locked && <label className="block grow"><span className="label block">Motif affiché au client (facultatif)</span><input name="reason" placeholder="Facture de novembre impayée" className="input mt-2" /></label>}
      <Submit className={locked ? "btn btn-secondary" : "btn btn-secondary !text-danger"}>{locked ? "Déverrouiller" : "Verrouiller maintenant"}</Submit>
      <div className="w-full"><Message s={s} /></div>
    </form>
  );
}

export function SettingsForm({ v }: { v: { trialDays: number; warnDays: number; graceHours: number; paymentInstructions: string; supportPhone: string } }) {
  const [s, action] = useActionState<PlatformState, FormData>(saveSettings, {});
  return (
    <form action={action} className="grid gap-4 md:grid-cols-3">
      {field("Durée de l'essai gratuit (jours)", "trialDays", { type: "number", min: 1, max: 90, defaultValue: v.trialDays })}
      {field("Prévenir avant l'échéance (jours)", "warnDays", { type: "number", min: 1, max: 60, defaultValue: v.warnDays })}
      {field("Délai après l'échéance (heures)", "graceHours", { type: "number", min: 0, max: 168, defaultValue: v.graceHours })}
      <label className="block md:col-span-3"><span className="label block">Comment payer (affiché sur le compte verrouillé)</span><textarea name="paymentInstructions" rows={4} defaultValue={v.paymentInstructions} placeholder="Mobile Money au numéro …, au nom de NEXUS TECHNOLOGIES CORP. Envoyez la référence sur WhatsApp." className="input mt-2 !py-3" /></label>
      {field("Téléphone Distrium (support)", "supportPhone", { defaultValue: v.supportPhone, placeholder: "+242 06 000 00 00" })}
      <div className="space-y-3 md:col-span-3"><Message s={s} /><Submit>Enregistrer les réglages</Submit></div>
    </form>
  );
}

export function SiteForm({ v }: { v: Record<"contactWhatsapp" | "contactEmail" | "legalName" | "legalAddress" | "legalRegistration" | "legalDirector", string> }) {
  const [s, action] = useActionState<PlatformState, FormData>(saveSite, {});
  // Les valeurs saisies restent affichées, même après une erreur.
  const [values, setValues] = useState(v);
  const input = (label: string, name: keyof typeof v, placeholder: string) =>
    field(label, name, { placeholder, maxLength: 190, value: values[name], onChange: (e) => setValues((x) => ({ ...x, [name]: e.target.value })) });
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="grid gap-4 md:grid-cols-2">
      <h3 className="font-medium md:col-span-2">Contact commercial</h3>
      {input("Numéro WhatsApp (avec indicatif)", "contactWhatsapp", "+242 06 000 00 00")}
      {input("Adresse e-mail", "contactEmail", "contact@exemple.com")}
      <h3 className="mt-2 font-medium md:col-span-2">Mentions légales</h3>
      {input("Raison sociale", "legalName", "NEXUS TECHNOLOGIES CORP")}
      {input("Adresse du siège", "legalAddress", "Rue, quartier, ville, pays")}
      {input("Immatriculation (RCCM, NIU…)", "legalRegistration", "Numéro d'enregistrement")}
      {input("Responsable de la publication", "legalDirector", "Nom et fonction")}
      <div className="space-y-3 md:col-span-2"><Message s={s} /><Submit>Enregistrer</Submit></div>
    </form>
  );
}

export function PlanForm({ plan }: { plan?: PlanOption & { active: boolean } }) {
  const [s, action] = useActionState<PlatformState, FormData>(savePlan, {});
  return (
    <form action={action} className="grid items-end gap-3 md:grid-cols-4">
      <input type="hidden" name="id" value={plan?.id ?? ""} />
      {field("Nom", "name", { required: true, defaultValue: plan?.name, placeholder: "Essentiel" })}
      {field("Prix par mois (F CFA)", "monthlyPrice", { type: "number", min: 0, required: true, defaultValue: plan?.monthlyPrice })}
      {field("Dépôts", "maxDepots", { type: "number", min: 1, required: true, defaultValue: plan?.maxDepots ?? 1 })}
      {field("Utilisateurs", "maxUsers", { type: "number", min: 1, required: true, defaultValue: plan?.maxUsers ?? 5 })}
      {plan && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="active" defaultChecked={plan.active} /> Proposée</label>}
      <div><Submit className="btn btn-secondary">{plan ? "Enregistrer" : "Ajouter la formule"}</Submit></div>
      <div className="md:col-span-4"><Message s={s} /></div>
    </form>
  );
}
