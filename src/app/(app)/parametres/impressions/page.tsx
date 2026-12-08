import type { Metadata } from "next";
import { readSettings, DOC_TYPES } from "@/lib/settings";
import { ActionForm, Check, Input, Section, Select, Textarea } from "@/components/ui/form";
import { PageHeader, ReadOnlyNote } from "@/components/ui/list";
import { savePrintingSettings } from "../actions";
import { settingsCtx } from "../ctx";

export const metadata: Metadata = { title: "Numérotation et impressions" };

export default async function PrintingPage() {
  const { company: c, canEdit, db } = await settingsCtx();
  const s = readSettings(c.settings);
  const depot = await db.depot.findFirst({ orderBy: { code: "asc" } });
  const year = new Date().getFullYear();
  return (
    <>
      <PageHeader title="Numérotation et impressions" parent={{ label: "Paramètres" }} />
      {!canEdit && <ReadOnlyNote />}
      <div className="panel p-6">
        <ActionForm action={savePrintingSettings} readOnly={!canEdit}>
          <Section title="Préfixes des documents" sub={`Numérotation continue par type, dépôt et année. Exemple : ${s.numbering.prefixes.VTE}-${depot?.code ?? "D01"}-${year}-000123.`}>
            {Object.entries(DOC_TYPES).map(([k, label]) => (
              <Input key={k} name={`px_${k}`} label={label} required defaultValue={s.numbering.prefixes[k]} maxLength={8} className="[&_input]:font-mono [&_input]:uppercase" />
            ))}
          </Section>
          <Section title="Impressions">
            <Select name="format" label="Format par défaut" defaultValue={s.printing.format} options={[{ value: "80mm", label: "Ticket 80 mm" }, { value: "A5", label: "A5" }, { value: "A4", label: "A4" }]} />
            <Input name="copies" label="Nombre d'exemplaires" defaultValue={s.printing.copies} inputMode="numeric" />
            <Check name="autoPrint" label="Imprimer automatiquement à la validation" defaultChecked={s.printing.autoPrint} className="sm:col-span-2" />
            <Textarea name="legalFooter" label="Mentions légales en pied de facture" defaultValue={s.printing.legalFooter} className="sm:col-span-2" />
          </Section>
        </ActionForm>
      </div>
    </>
  );
}
