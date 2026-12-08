import type { Metadata } from "next";
import { getCountry } from "@/lib/countries";
import { formatDate } from "@/lib/money";
import { ActionForm, Input, Section } from "@/components/ui/form";
import { Card, PageHeader, ReadOnlyNote } from "@/components/ui/list";
import { addExchangeRate, saveCompany } from "./actions";
import { settingsCtx } from "./ctx";

export const metadata: Metadata = { title: "Entreprise et pays" };

export default async function CompanySettingsPage() {
  const { company: c, canEdit, db } = await settingsCtx();
  const country = getCountry(c.countryCode);
  const rates = c.secondaryCurrency ? await db.exchangeRate.findMany({ where: { currency: c.secondaryCurrency }, orderBy: { validFrom: "desc" }, take: 12 }) : [];
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHeader title="Entreprise et pays" parent={{ label: "Paramètres" }} />
      {!canEdit && <ReadOnlyNote />}
      <Card title={`Profil pays : ${country.name}`} sub="Choisi à l'installation ; il fixe la devise, les libellés fiscaux et le format des téléphones.">
        <dl className="grid gap-x-8 gap-y-3 text-[0.94rem] sm:grid-cols-4">
          {[["Devise", c.currency], ["Identifiant fiscal", c.taxIdLabel], ["Registre du commerce", c.tradeRegisterLabel], ["Indicatif téléphone", country.phonePrefix]].map(([k, v]) => (
            <div key={k}><dt className="text-[0.84rem] text-ink-3">{k}</dt><dd className="mt-0.5 font-medium">{v}</dd></div>
          ))}
        </dl>
        <p className="mt-4 text-[0.86rem] text-ink-3">{country.notes}</p>
      </Card>
      <div className="panel p-6">
        <ActionForm action={saveCompany} readOnly={!canEdit}>
          <Section title="Identité" sub="Imprimée en tête des factures et des tickets.">
            <Input name="legalName" label="Raison sociale" required defaultValue={c.legalName} className="sm:col-span-2" />
            <Input name="shortName" label="Sigle ou nom commercial" defaultValue={c.shortName} />
            <Input name="taxId" label={c.taxIdLabel} defaultValue={c.taxId} />
            <Input name="tradeRegister" label={c.tradeRegisterLabel} defaultValue={c.tradeRegister} />
            <Input name="phone" label="Téléphone" type="tel" defaultValue={c.phone} />
            <Input name="address" label="Adresse" defaultValue={c.address} className="sm:col-span-2" />
            <Input name="logoUrl" label="Lien du logo" defaultValue={c.logoUrl} hint="Adresse web d'une image PNG ou JPG." className="sm:col-span-2" />
          </Section>
          <Section title="Devise secondaire" sub="Pour afficher un équivalent (ex. USD en RDC).">
            <Input name="secondaryCurrency" label="Code devise" defaultValue={c.secondaryCurrency} placeholder="USD" maxLength={3} className="[&_input]:uppercase" hint="Laissez vide si inutile." />
          </Section>
        </ActionForm>
      </div>
      {c.secondaryCurrency && (
        <Card title={`Taux de change ${c.secondaryCurrency} → ${c.currency}`} sub="Chaque taux s'applique à partir de sa date ; l'historique est conservé.">
          {rates.length > 0 && (
            <ul className="mb-5 divide-y divide-line text-[0.92rem]">
              {rates.map((r) => <li key={r.id} className="flex justify-between py-2"><span>Depuis le {formatDate(r.validFrom)}</span><span className="num font-medium">1 {r.currency} = {Number(r.rate).toLocaleString("fr-FR")} {c.currency}</span></li>)}
            </ul>
          )}
          {canEdit && (
            <ActionForm action={addExchangeRate} submitLabel="Ajouter le taux" hidden={{ currency: c.secondaryCurrency }}>
              <div className="grid max-w-xl gap-4 sm:grid-cols-2">
                <Input name="rate" label={`1 ${c.secondaryCurrency} =`} required inputMode="decimal" suffix={c.currency} />
                <Input name="validFrom" label="À partir du" required type="date" defaultValue={today} />
              </div>
            </ActionForm>
          )}
        </Card>
      )}
    </>
  );
}
