import type { Metadata } from "next";
import { readSettings } from "@/lib/settings";
import { ActionForm, Check, Input, Money, Section, Select } from "@/components/ui/form";
import { Card, Disclosure, PageHeader, Pill, ReadOnlyNote } from "@/components/ui/list";
import { saveCustomerType, saveSalesSettings } from "../actions";
import { settingsCtx } from "../ctx";

export const metadata: Metadata = { title: "Ventes, caisse et stock" };

export default async function SalesSettingsPage() {
  const { company: c, canEdit, db } = await settingsCtx();
  const s = readSettings(c.settings);
  const types = await db.customerType.findMany({ orderBy: { name: "asc" } });
  const sym = c.currency === "XAF" ? "F" : c.currency;
  const TypeFields = ({ t }: { t?: (typeof types)[number] }) => (
    <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <Input name="name" label="Nom" required defaultValue={t?.name} placeholder="Bar" />
      <Input name="code" label="Code" required defaultValue={t?.code} placeholder="bar" />
      <Check name="usesWholesalePrice" label="Paie le prix de gros" hint="Sinon, le prix de détail s'applique." defaultChecked={t?.usesWholesalePrice ?? true} />
      <Check name="isWholesale" label="Grossiste" hint="Concerné par l'exonération de TVA sur les ventes en gros." defaultChecked={t?.isWholesale} />
    </div>
  );
  return (
    <>
      <PageHeader title="Ventes, caisse et stock" parent={{ label: "Paramètres" }} />
      {!canEdit && <ReadOnlyNote />}
      <div className="panel mb-6 p-6">
        <ActionForm action={saveSalesSettings} readOnly={!canEdit}>
          <Section title="Ventes et crédit" sub="Contrôles appliqués à la validation des ventes.">
            <Select name="creditControl" label="Dépassement du plafond de crédit" defaultValue={s.sales.creditControl} options={[{ value: "block", label: "Bloquant (le gérant peut forcer)" }, { value: "warn", label: "Simple avertissement" }]} />
            <Select name="cashierPriceEdit" label="Le caissier peut modifier le prix" defaultValue={s.sales.cashierPriceEdit} options={[{ value: "down", label: "Seulement à la baisse" }, { value: "yes", label: "Oui" }, { value: "no", label: "Non" }]} />
            <Input name="cashierMaxDiscountPct" label="Remise maximum du caissier" defaultValue={s.sales.cashierMaxDiscountPct} inputMode="decimal" suffix="%" />
            <Select name="belowCost" label="Vente sous le prix d'achat" defaultValue={s.sales.belowCost} options={[{ value: "warn", label: "Avertissement" }, { value: "forbid", label: "Interdite" }]} />
            <Select name="retailUnit" label="Unité de vente au détail" defaultValue={s.sales.retailUnit} options={[{ value: "case", label: "Casier" }, { value: "bottle", label: "Bouteille" }]} />
            <Input name="overdueReminderDays" label="Relance des impayés après" defaultValue={s.sales.overdueReminderDays} inputMode="numeric" suffix="jours" />
            <Input name="inactiveCustomerDays" label="Client inactif après" defaultValue={s.sales.inactiveCustomerDays} inputMode="numeric" suffix="jours" />
          </Section>
          <Section title="Achats">
            <Select name="valuation" label="Valorisation du stock" defaultValue={s.purchases.valuation} options={[{ value: "last", label: "Dernier prix d'achat" }, { value: "wac", label: "Prix moyen pondéré" }]} />
            <Check name="storekeeperValidates" label="Le magasinier valide les réceptions" defaultChecked={s.purchases.storekeeperValidates} />
          </Section>
          <Section title="Caisse">
            <Check name="singleRegister" label="Caisse unique par dépôt" hint="Sinon, une caisse par caissier." defaultChecked={s.cash.singleRegister} className="sm:col-span-2" />
            <Money name="cashierExpenseCap" label="Plafond de dépense du caissier" defaultValue={s.cash.cashierExpenseCap} suffix={sym} />
            <Money name="closingGapThreshold" label="Seuil d'écart à la clôture" defaultValue={s.cash.closingGapThreshold} suffix={sym} hint="Au-delà, motif obligatoire et alerte au gérant." />
            <fieldset className="sm:col-span-2">
              <legend className="label">Modes de paiement actifs</legend>
              <div className="mt-1 grid sm:grid-cols-2">
                {([["cash", "Espèces"], ["mobile_money", "Mobile Money"], ["cheque", "Chèque"], ["transfer", "Virement"]] as const).map(([k, l]) => (
                  <Check key={k} name={`pm_${k}`} label={l} defaultChecked={s.cash.paymentModes.includes(k)} />
                ))}
              </div>
            </fieldset>
            <Input name="mobileOperators" label="Opérateurs Mobile Money" defaultValue={s.cash.mobileOperators.join(", ")} hint="Séparés par des virgules." className="sm:col-span-2" />
          </Section>
          <Section title="Stock">
            <Check name="fridgeEnabled" label="Stock frigo activé" defaultChecked={s.stock.fridgeEnabled} className="sm:col-span-2" />
            <Check name="blindInventory" label="Inventaire en aveugle" hint="Le compteur ne voit pas le stock théorique." defaultChecked={s.stock.blindInventory} className="sm:col-span-2" />
            <Check name="blockSalesDuringInventory" label="Bloquer les ventes pendant un inventaire" defaultChecked={s.stock.blockSalesDuringInventory} className="sm:col-span-2" />
          </Section>
        </ActionForm>
      </div>

      <Card title="Types de clients" sub="Déterminent le prix appliqué : prix spécifique du type, sinon prix de gros ou de détail.">
        <div className="divide-y divide-line">
          {types.map((t) => (
            <Disclosure key={t.id} summary={
              <span className="flex flex-1 flex-wrap items-center justify-between gap-3">
                <span className="font-medium">{t.name} <span className="font-mono text-[0.82rem] font-normal text-ink-3">{t.code}</span></span>
                <span className="flex gap-2">{t.isWholesale && <Pill tone="info">Grossiste</Pill>}<Pill>{t.usesWholesalePrice ? "Prix de gros" : "Prix de détail"}</Pill></span>
              </span>}>
              <ActionForm action={saveCustomerType} readOnly={!canEdit} hidden={{ id: t.id }}><TypeFields t={t} /></ActionForm>
            </Disclosure>
          ))}
        </div>
        {canEdit && (
          <Disclosure className="mt-2 border-t border-line pt-2" summary={<span className="font-medium text-brand">Ajouter un type de client</span>}>
            <ActionForm action={saveCustomerType} submitLabel="Ajouter le type"><TypeFields /></ActionForm>
          </Disclosure>
        )}
      </Card>
    </>
  );
}
