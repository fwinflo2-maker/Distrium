"use client";
import { ActionForm, Check, Input, Money, Section } from "@/components/ui/form";
import { saveSupplier } from "../actions";

export interface SupplierValues { id?: string; code?: string; name?: string; phone?: string | null; address?: string | null; taxId?: string | null; paymentDays?: number; minOrderQty?: number; loadingFee?: number; active?: boolean }

export default function SupplierForm({ s, currency, taxIdLabel, readOnly }: { s: SupplierValues; currency: string; taxIdLabel: string; readOnly: boolean }) {
  return (
    <ActionForm action={saveSupplier} cancelHref="/catalogue/fournisseurs" readOnly={readOnly} hidden={s.id ? { id: s.id } : undefined}>
      <Section title="Identité">
        <Input name="name" label="Nom" required defaultValue={s.name} className="sm:col-span-2" autoFocus={!s.id} />
        <Input name="code" label="Code" required defaultValue={s.code} placeholder="BRASCO" className="[&_input]:font-mono [&_input]:uppercase" />
        <Input name="taxId" label={taxIdLabel} defaultValue={s.taxId} />
        <Input name="phone" label="Téléphone" defaultValue={s.phone} type="tel" />
        <Input name="address" label="Adresse" defaultValue={s.address} />
      </Section>
      <Section title="Conditions" sub="Utilisées à la réception des achats.">
        <Input name="paymentDays" label="Délai de paiement" defaultValue={s.paymentDays ?? 0} inputMode="numeric" suffix="jours" hint="0 = paiement comptant." />
        <Input name="minOrderQty" label="Quantité minimale de commande" defaultValue={s.minOrderQty ?? 0} inputMode="decimal" suffix="casiers" />
        <Money name="loadingFee" label="Frais de chargement par casier" defaultValue={s.loadingFee ?? 0} suffix={currency === "XAF" ? "F" : currency} />
        <Check name="active" label="Fournisseur actif" defaultChecked={s.active ?? true} className="sm:col-span-2" />
      </Section>
    </ActionForm>
  );
}
