import type { Metadata } from "next";
import { formatDate, formatMoney } from "@/lib/money";
import { ActionForm, Check, Choice, Input, Section, Select } from "@/components/ui/form";
import { Active, Card, Disclosure, PageHeader, ReadOnlyNote } from "@/components/ui/list";
import { addVatRate, saveTax, saveTaxConfig } from "../actions";
import { settingsCtx } from "../ctx";

export const metadata: Metadata = { title: "Fiscalité" };

export default async function TaxPage() {
  const { company: c, canEdit, db } = await settingsCtx();
  const [rates, taxes, cats] = await Promise.all([
    db.vatRate.findMany({ orderBy: { validFrom: "desc" } }),
    db.tax.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }], include: { category: true } }),
    db.category.findMany({ orderBy: { name: "asc" } }),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const current = rates.find((r) => r.validFrom.toISOString().slice(0, 10) <= today);
  const catOpts = cats.map((x) => ({ value: x.id, label: x.name }));
  const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

  const TaxFields = ({ t }: { t?: (typeof taxes)[number] }) => (
    <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
      <Input name="name" label="Nom de la taxe" required defaultValue={t?.name} placeholder="Droit d'accises" />
      <Select name="categoryId" label="Catégorie" defaultValue={t?.categoryId} options={catOpts} placeholder="Toutes" />
      <Select name="kind" label="Calcul" required defaultValue={t?.kind ?? "PERCENT"} options={[{ value: "PERCENT", label: "Pourcentage du HT" }, { value: "PER_UNIT", label: "Montant par casier" }]} />
      <Input name="value" label="Valeur" required defaultValue={t ? Number(t.value) : undefined} inputMode="decimal" />
      <Input name="validFrom" label="Début" required type="date" defaultValue={t ? iso(t.validFrom) : today} />
      <Input name="validTo" label="Fin" type="date" defaultValue={t ? iso(t.validTo) : ""} hint="Vide = sans fin." />
      <Check name="active" label="Active" defaultChecked={t?.active ?? true} />
    </div>
  );

  return (
    <>
      <PageHeader title="Fiscalité" parent={{ label: "Paramètres" }} sub="Les valeurs proposées sont indicatives : vérifiez-les selon la réglementation en vigueur." />
      {!canEdit && <ReadOnlyNote />}
      <div className="panel mb-6 p-6">
        <ActionForm action={saveTaxConfig} readOnly={!canEdit}>
          <Section title="TVA" sub="S'applique aux prochains documents ; les documents enregistrés ne changent pas.">
            <Check name="pricesIncludeVat" label="Prix saisis TTC" hint="Sinon, les prix du catalogue sont hors taxes." defaultChecked={c.pricesIncludeVat} className="sm:col-span-2" />
            <Check name="vatOnWholesale" label="TVA sur les ventes en gros" hint="Décochez si la loi exonère les grossistes (ex. Centrafrique)." defaultChecked={c.vatOnWholesale} className="sm:col-span-2" />
          </Section>
          <Section title="Régime des prix">
            <Choice name="priceMode" label="Les prix de vente sont…" defaultValue={c.priceMode} className="sm:col-span-2" options={[
              { value: "FREE", label: "Libres", hint: "Chaque dépôt fixe ses prix." },
              { value: "CONTROLLED", label: "Encadrés", hint: "Prix conseillés par le brasseur." },
              { value: "REGULATED", label: "Homologués", hint: "Aucune vente au-dessus du prix homologué." },
            ]} />
          </Section>
        </ActionForm>
      </div>

      <Card title="Taux de TVA" sub={current ? `Taux en vigueur : ${Number(current.rate).toLocaleString("fr-FR")} % depuis le ${formatDate(current.validFrom)}.` : "Aucun taux en vigueur : saisissez-en un avant de vendre."}>
        {rates.length > 0 && (
          <ul className="mb-5 divide-y divide-line text-[0.92rem]">
            {rates.map((r) => (
              <li key={r.id} className="flex justify-between py-2">
                <span>À partir du {formatDate(r.validFrom)}{r === current && <span className="pill ml-2 bg-success-soft text-success">En vigueur</span>}</span>
                <span className="num font-medium">{Number(r.rate).toLocaleString("fr-FR")} %</span>
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <ActionForm action={addVatRate} submitLabel="Ajouter le taux">
            <div className="grid max-w-xl gap-4 sm:grid-cols-2">
              <Input name="rate" label="Nouveau taux" required inputMode="decimal" suffix="%" placeholder="19,25" />
              <Input name="validFrom" label="À partir du" required type="date" defaultValue={today} />
            </div>
          </ActionForm>
        )}
      </Card>

      <Card title="Accises et autres taxes" sub="Par catégorie, en pourcentage du HT ou en montant par casier.">
        {taxes.length === 0 && <p className="mb-4 text-ink-3">Aucune taxe enregistrée.</p>}
        <div className="divide-y divide-line">
          {taxes.map((t) => (
            <Disclosure key={t.id} summary={
              <span className="flex flex-1 flex-wrap items-center justify-between gap-3">
                <span><span className="font-medium">{t.name}</span> <span className="text-ink-3">· {t.category?.name ?? "toutes catégories"}</span></span>
                <span className="flex items-center gap-3"><span className="num">{t.kind === "PERCENT" ? `${Number(t.value).toLocaleString("fr-FR")} %` : `${formatMoney(t.value, c.currency)} / casier`}</span><Active on={t.active} /></span>
              </span>}>
              <ActionForm action={saveTax} readOnly={!canEdit} hidden={{ id: t.id }}><TaxFields t={t} /></ActionForm>
            </Disclosure>
          ))}
        </div>
        {canEdit && (
          <Disclosure className="mt-2 border-t border-line pt-2" summary={<span className="font-medium text-brand">Ajouter une taxe</span>}>
            <ActionForm action={saveTax} submitLabel="Ajouter la taxe"><TaxFields /></ActionForm>
          </Disclosure>
        )}
      </Card>
    </>
  );
}
