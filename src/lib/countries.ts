// Profils pays (cahier des charges § 9.2, spécifications § 2).
// Valeurs indicatives à vérifier par l'acheteur. TVA et accises NON préremplies.

export type PriceMode = "FREE" | "CONTROLLED" | "REGULATED";
export type DepositMode = "CASH" | "EXCHANGE" | "LOAN";

export interface SuggestedRebateRule {
  name: string;
  direction: "received" | "granted";
  method: "per_unit" | "percent" | "tiers" | "target";
  basis: "quantity" | "amount";
  period: "operation" | "monthly" | "quarterly" | "yearly";
}

export interface CountryProfile {
  code: string; name: string;
  currency: string; currencyDecimals: number; secondaryCurrency: string | null;
  taxIdLabel: string; tradeRegisterLabel: string; phonePrefix: string;
  vatRate: null; vatOnWholesale: boolean; pricesIncludeVat: boolean;
  priceMode: PriceMode; rebatesEnabled: boolean;
  depositMode: DepositMode; depositInInvoice: boolean;
  suggestedSuppliers: string[]; suggestedRebateRules: SuggestedRebateRule[];
  notes: string;
}

export const DISCLAIMER =
  "Les valeurs proposées sont indicatives. Vérifiez-les selon la réglementation en vigueur et vos accords avec vos fournisseurs.";

const base = { currency: "XAF", currencyDecimals: 0, secondaryCurrency: null, tradeRegisterLabel: "RCCM", vatRate: null, vatOnWholesale: true, pricesIncludeVat: true, depositInInvoice: true } as const;

export const COUNTRIES: CountryProfile[] = [
  { ...base, code: "CM", name: "Cameroun", taxIdLabel: "NIU", phonePrefix: "+237", priceMode: "CONTROLLED", rebatesEnabled: true, depositMode: "CASH",
    suggestedSuppliers: ["SABC", "UCB", "Guinness"],
    suggestedRebateRules: [{ name: "Ristourne brasseur par casier", direction: "received", method: "per_unit", basis: "quantity", period: "monthly" }],
    notes: "Ristourne par casier publique et souvent modifiée ; frais de chargement par casier." },
  { ...base, code: "CG", name: "Congo", taxIdLabel: "NIU", phonePrefix: "+242", priceMode: "REGULATED", rebatesEnabled: false, depositMode: "LOAN",
    suggestedSuppliers: ["Brasco", "Bralico"], suggestedRebateRules: [],
    notes: "Prix homologués par le ministère du Commerce (loi n° 6-94)." },
  { ...base, code: "TD", name: "Tchad", taxIdLabel: "NIF", phonePrefix: "+235", priceMode: "FREE", rebatesEnabled: true, depositMode: "CASH",
    suggestedSuppliers: ["Brasseries du Tchad"],
    suggestedRebateRules: [{ name: "Prime trimestrielle sur objectif", direction: "received", method: "target", basis: "quantity", period: "quarterly" }],
    notes: "Partenariat annuel avec les grossistes, primes selon la performance." },
  { ...base, code: "CF", name: "Centrafrique", taxIdLabel: "NIF", phonePrefix: "+236", vatOnWholesale: false, priceMode: "FREE", rebatesEnabled: true, depositMode: "CASH",
    suggestedSuppliers: ["MOCAF"], suggestedRebateRules: [],
    notes: "Loi de finances 2009 (art. 4) : ventes en gros exonérées de TVA." },
  { ...base, code: "GA", name: "Gabon", taxIdLabel: "NIF", phonePrefix: "+241", priceMode: "FREE", rebatesEnabled: true, depositMode: "CASH",
    suggestedSuppliers: ["Sobraga"], suggestedRebateRules: [],
    notes: "Verre consigné majoritaire ; module accises à activer." },
  { ...base, code: "GQ", name: "Guinée équatoriale", taxIdLabel: "NIF", phonePrefix: "+240", priceMode: "FREE", rebatesEnabled: false, depositMode: "CASH",
    suggestedSuppliers: [], suggestedRebateRules: [], notes: "Profil neutre : tout est à saisir." },
  { ...base, code: "CD", name: "RDC", currency: "CDF", secondaryCurrency: "USD", taxIdLabel: "NIF", phonePrefix: "+243", priceMode: "FREE", rebatesEnabled: true, depositMode: "CASH",
    suggestedSuppliers: ["Bracongo", "Bralima"], suggestedRebateRules: [],
    notes: "Prix de gros en francs congolais avec équivalent en dollars." },
];

export function getCountry(code: string): CountryProfile {
  const c = COUNTRIES.find((x) => x.code === code);
  if (!c) throw new Error(`Pays inconnu : ${code}`);
  return c;
}
