"use client";
import { ActionForm, Check, FieldError, Input, Money, Section, Select } from "@/components/ui/form";
import { saveArticle } from "../actions";

type Opt = { value: string; label: string };
export interface ArticleValues {
  id?: string; code?: string; barcode?: string | null; name?: string; brand?: string | null; format?: string | null;
  categoryId?: string; supplierId?: string; packagingId?: string | null; unitsPerCase?: number;
  purchasePrice?: number; wholesalePrice?: number; retailPrice?: number | null; minPrice?: number | null; regulatedPrice?: number | null;
  alertThreshold?: number; fridgeSellable?: boolean; active?: boolean; typePrices?: Record<string, number>;
}

export default function ArticleForm({ a, categories, suppliers, packagings, types, regulated, currency, canPrices, canCosts, readOnly, retailUnit }: {
  a: ArticleValues; categories: Opt[]; suppliers: Opt[]; packagings: Opt[]; types: { id: string; name: string; rule: string }[];
  regulated: boolean; currency: string; canPrices: boolean; canCosts: boolean; readOnly: boolean; retailUnit: "case" | "bottle";
}) {
  const sym = currency === "XAF" ? "F" : currency;
  return (
    <ActionForm action={saveArticle} cancelHref="/catalogue" readOnly={readOnly} hidden={a.id ? { id: a.id } : undefined}>
      <Section title="Identification" sub="Le code peut être saisi ou scanné avec un lecteur de codes-barres.">
        <Input name="name" label="Désignation" required defaultValue={a.name} placeholder="Castel 65 cl" className="sm:col-span-2" autoFocus={!a.id} />
        <Input name="code" label="Code" required defaultValue={a.code} className="[&_input]:font-mono [&_input]:uppercase" />
        <Input name="barcode" label="Code-barres" defaultValue={a.barcode} inputMode="numeric" />
        <Input name="brand" label="Marque" defaultValue={a.brand} />
        <Input name="format" label="Format" defaultValue={a.format} placeholder="12 × 65 cl" />
        <Select name="categoryId" label="Catégorie" required defaultValue={a.categoryId} options={categories} placeholder="Choisir…" />
        <Select name="supplierId" label="Fournisseur principal" required defaultValue={a.supplierId} options={suppliers} placeholder="Choisir…" />
      </Section>

      <Section title="Conditionnement" sub="Les unités par casier permettent la vente à la bouteille.">
        <Input name="unitsPerCase" label="Unités par casier" required defaultValue={a.unitsPerCase ?? 12} inputMode="numeric" />
        <Select name="packagingId" label="Emballage consigné" defaultValue={a.packagingId} options={packagings} placeholder="Aucun (canette, PET…)" hint="Laissez vide si l'article n'est pas consigné." />
        <Input name="alertThreshold" label="Seuil d'alerte" defaultValue={a.alertThreshold ?? 0} inputMode="decimal" suffix="casiers" />
        <div className="sm:col-span-2">
          <Check name="fridgeSellable" label="Vendable au frigo" hint="Autorise la vente au détail depuis le stock frigo." defaultChecked={a.fridgeSellable} />
          <Check name="active" label="Article actif" hint="Un article inactif n'apparaît plus dans les ventes." defaultChecked={a.active ?? true} />
        </div>
      </Section>

      {canPrices && (
        <Section title="Prix par casier" sub={regulated ? "Mode prix homologués : aucun prix ne peut dépasser le prix homologué." : "Un changement de prix ne modifie pas les documents déjà enregistrés."}>
          {canCosts && <Money name="purchasePrice" label="Prix d'achat" required defaultValue={a.purchasePrice} suffix={sym} />}
          <Money name="wholesalePrice" label="Prix de gros" required defaultValue={a.wholesalePrice} suffix={sym} />
          <Money name="retailPrice" label={retailUnit === "bottle" ? "Prix de détail (bouteille)" : "Prix de détail"} defaultValue={a.retailPrice} suffix={sym} />
          <Money name="minPrice" label="Prix minimum de vente" defaultValue={a.minPrice} suffix={sym} hint="En dessous, la vente est bloquée sauf pour le gérant." />
          <Money name="regulatedPrice" label="Prix homologué" required={regulated} defaultValue={a.regulatedPrice} suffix={sym} hint={regulated ? undefined : "Facultatif : votre pays n'est pas en mode prix homologués."} />
        </Section>
      )}

      {canPrices && types.length > 0 && (
        <Section title="Prix par type de client" sub="Laissez vide pour appliquer la règle par défaut indiquée.">
          {types.map((t) => (
            <Money key={t.id} name={`tp_${t.id}`} label={t.name} defaultValue={a.typePrices?.[t.id]} suffix={sym} hint={`Par défaut : ${t.rule}`} />
          ))}
          <FieldError name="typePrices" className="sm:col-span-2" />
        </Section>
      )}
    </ActionForm>
  );
}

