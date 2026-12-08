import type { Metadata } from "next";
import { readSettings } from "@/lib/settings";
import { ActionForm, Check, Choice, Input, Section } from "@/components/ui/form";
import { PageHeader, ReadOnlyNote } from "@/components/ui/list";
import { savePackagingSettings } from "../actions";
import { settingsCtx } from "../ctx";

export const metadata: Metadata = { title: "Emballages et ristournes" };

export default async function PackagingSettingsPage() {
  const { company: c, canEdit } = await settingsCtx();
  const s = readSettings(c.settings);
  return (
    <>
      <PageHeader title="Emballages et ristournes" parent={{ label: "Paramètres" }} />
      {!canEdit && <ReadOnlyNote />}
      <div className="panel p-6">
        <ActionForm action={savePackagingSettings} readOnly={!canEdit}>
          <Section title="Consigne" sub="Comment les emballages circulent entre le brasseur, le dépôt et les clients.">
            <Choice name="depositMode" label="Mode de consigne" defaultValue={c.depositMode} className="sm:col-span-2" options={[
              { value: "CASH", label: "Caution payée", hint: "Le client paie une caution, remboursée au retour." },
              { value: "EXCHANGE", label: "Échange plein / vide", hint: "Un vide rendu pour un plein acheté." },
              { value: "LOAN", label: "Prêt du brasseur", hint: "Les emballages restent propriété du brasseur." },
            ]} />
            <Check name="depositInInvoice" label="Caution portée sur la facture" defaultChecked={c.depositInInvoice} className="sm:col-span-2" />
            <Input name="brokenRetentionPct" label="Retenue sur emballage cassé" defaultValue={s.packaging.brokenRetentionPct} inputMode="decimal" suffix="%" hint="Part de la caution non remboursée." />
            <Input name="unreturnedAlertDays" label="Alerte « vides non rendus » après" defaultValue={s.packaging.unreturnedAlertDays} inputMode="numeric" suffix="jours" />
          </Section>
          <Section title="Ristournes" sub="Les règles et les relevés se gèrent dans le menu Ristournes (Lot 3).">
            <Check name="rebatesEnabled" label="Ristournes activées" hint="Calcul des ristournes reçues des brasseurs et accordées aux clients." defaultChecked={c.rebatesEnabled} className="sm:col-span-2" />
          </Section>
        </ActionForm>
      </div>
    </>
  );
}
