"use client";
import { ActionForm, Check, Input, Money, Section, Select } from "@/components/ui/form";
import { saveCustomer } from "./actions";

type Opt = { value: string; label: string };
export interface CustomerValues {
  id?: string; code?: string; name?: string; customerTypeId?: string; phone?: string; district?: string | null; city?: string | null;
  salesRepId?: string | null; creditLimit?: number; paymentDays?: number; depositExempt?: boolean; pickupFee?: number; status?: string;
}

export const CUSTOMER_STATUS: Opt[] = [{ value: "ACTIVE", label: "Actif" }, { value: "BLOCKED", label: "Bloqué" }, { value: "PENDING", label: "En attente de validation" }];

export default function CustomerForm({ c, types, reps, currency, phonePrefix, canManage, canCredit, own, readOnly }: {
  c: CustomerValues; types: Opt[]; reps: Opt[]; currency: string; phonePrefix: string; canManage: boolean; canCredit: boolean; own: boolean; readOnly: boolean;
}) {
  const sym = currency === "XAF" ? "F" : currency;
  return (
    <ActionForm action={saveCustomer} cancelHref={c.id ? `/clients/${c.id}` : "/clients"} readOnly={readOnly} hidden={c.id ? { id: c.id } : undefined}
      submitLabel={c.id ? "Enregistrer" : own ? "Créer et soumettre au gérant" : "Créer le client"}>
      <Section title="Identité" sub={c.id ? undefined : "Laissez le code vide : il sera attribué automatiquement (format CLI-00001)."}>
        <Input name="name" label="Nom ou enseigne" required defaultValue={c.name} className="sm:col-span-2" autoFocus={!c.id} />
        <Select name="customerTypeId" label="Type de client" required defaultValue={c.customerTypeId} options={types} placeholder="Choisir…" />
        <Input name="code" label="Code" defaultValue={c.code} placeholder="Automatique" className="[&_input]:font-mono [&_input]:uppercase" />
        <Input name="phone" label="Téléphone" required type="tel" defaultValue={c.phone} placeholder={`${phonePrefix} 06 600 00 00`} hint="Saisi sans indicatif, il est complété au format du pays." />
        <Input name="district" label="Quartier ou adresse" defaultValue={c.district} />
        <Input name="city" label="Ville" defaultValue={c.city} />
        {!own && <Select name="salesRepId" label="Commercial attitré" defaultValue={c.salesRepId} options={reps} placeholder="Aucun" />}
      </Section>
      {(canManage || canCredit) && (
        <Section title="Crédit et conditions" sub="Un plafond à 0 limite le client à la vente au comptant.">
          {canCredit && <Money name="creditLimit" label="Plafond de crédit" defaultValue={c.creditLimit ?? 0} suffix={sym} />}
          {canManage && <Input name="paymentDays" label="Délai de paiement" defaultValue={c.paymentDays ?? 0} inputMode="numeric" suffix="jours" />}
          {canManage && <Money name="pickupFee" label="Frais d'enlèvement par casier" defaultValue={c.pickupFee ?? 0} suffix={sym} hint="Si le client vient chercher lui-même." />}
          {canManage && <Select name="status" label="Statut" defaultValue={c.status ?? "ACTIVE"} options={CUSTOMER_STATUS} hint="Un client bloqué ne peut plus acheter à crédit." />}
          {canManage && <Check name="depositExempt" label="Exonéré de caution" hint="Sur décision du gérant : aucune caution facturée sur ses emballages." defaultChecked={c.depositExempt} className="sm:col-span-2" />}
        </Section>
      )}
    </ActionForm>
  );
}
