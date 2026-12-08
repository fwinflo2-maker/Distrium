"use client";
import { ActionForm, Check, Input, Money, Section, Select } from "@/components/ui/form";
import { savePackaging } from "../actions";
import { PACKAGING_TYPES } from "./types";

export default function PackagingForm({ p, currency, readOnly }: { p: { id?: string; code?: string; name?: string; type?: string; depositPrice?: number; returnable?: boolean; active?: boolean }; currency: string; readOnly: boolean }) {
  return (
    <ActionForm action={savePackaging} cancelHref="/catalogue/emballages" readOnly={readOnly} hidden={p.id ? { id: p.id } : undefined}>
      <Section title="Emballage" sub="La caution est facturée au client et remboursée au retour du vide.">
        <Input name="name" label="Nom" required defaultValue={p.name} placeholder="Casier 12 × 65 cl" className="sm:col-span-2" autoFocus={!p.id} />
        <Input name="code" label="Code" required defaultValue={p.code} placeholder="CAS12-65" className="[&_input]:font-mono [&_input]:uppercase" />
        <Select name="type" label="Type" required defaultValue={p.type ?? "CRATE"} options={Object.entries(PACKAGING_TYPES).map(([value, label]) => ({ value, label }))} />
        <Money name="depositPrice" label="Prix de caution" required defaultValue={p.depositPrice ?? 0} suffix={currency === "XAF" ? "F" : currency} />
        <div className="sm:col-span-2">
          <Check name="returnable" label="Consigné" hint="Si décoché, l'emballage n'est pas suivi chez le client." defaultChecked={p.returnable ?? true} />
          <Check name="active" label="Actif" defaultChecked={p.active ?? true} />
        </div>
      </Section>
    </ActionForm>
  );
}
