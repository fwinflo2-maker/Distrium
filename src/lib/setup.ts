// Assistant de première installation (cahier des charges § 9.1) : du choix du pays au plan de création.
import { z } from "zod";
import { getCountry } from "./countries";

export const DEFAULT_CATEGORIES = ["Bière", "Boisson gazeuse", "Eau", "Jus", "Vin", "Spiritueux", "Alcool mix", "Énergisante"];

export const PACKAGING_PRESETS = [
  { code: "CAS12-65", name: "Casier 12 × 65 cl", type: "CRATE" as const },
  { code: "CAS24-33", name: "Casier 24 × 33 cl", type: "CRATE" as const },
  { code: "CAS20-30", name: "Casier 20 × 30 cl", type: "CRATE" as const },
  { code: "FUT30", name: "Fût 30 L", type: "KEG" as const },
  { code: "PAL", name: "Palette", type: "PALLET" as const },
];

const money = z.coerce.number().min(0, "Montant positif attendu.");

export const setupSchema = z.object({
  country: z.string().length(2, "Choisissez un pays."),
  company: z.object({
    legalName: z.string().trim().min(2, "Saisissez la raison sociale."),
    shortName: z.string().trim().optional().default(""),
    taxId: z.string().trim().optional().default(""),
    tradeRegister: z.string().trim().optional().default(""),
    address: z.string().trim().optional().default(""),
    phone: z.string().trim().optional().default(""),
  }),
  tax: z.object({
    vatRate: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number({ error: "Saisissez le taux de TVA." })).pipe(z.number().min(0, "Le taux doit être positif.").max(100, "Le taux ne peut pas dépasser 100 %.")),
    vatOnWholesale: z.boolean(),
    pricesIncludeVat: z.boolean(),
    excises: z.array(z.object({ category: z.string(), kind: z.enum(["PER_UNIT", "PERCENT"]), value: money })).default([]),
  }),
  priceMode: z.enum(["FREE", "CONTROLLED", "REGULATED"]),
  packaging: z.object({
    depositMode: z.enum(["CASH", "EXCHANGE", "LOAN"]),
    depositInInvoice: z.boolean(),
    presets: z.array(z.object({ code: z.string(), depositPrice: money })).default([]),
  }),
  rebates: z.object({ enabled: z.boolean(), rules: z.array(z.string()).default([]) }),
  suppliers: z.array(z.string().trim().min(1)).default([]),
  depot: z.object({
    name: z.string().trim().min(2, "Saisissez le nom du premier dépôt."),
    adminName: z.string().trim().min(2, "Saisissez le nom de l'administrateur."),
    newPassword: z.string().optional().default(""),
  }),
});
export type SetupInput = z.infer<typeof setupSchema>;

/** Valeurs initiales de l'assistant pour un pays (profil § 9.2). La TVA n'est jamais préremplie. */
export function defaultsFor(code: string): Omit<SetupInput, "company" | "depot" | "tax"> & { tax: Omit<SetupInput["tax"], "vatRate"> & { vatRate: number | "" } } {
  const c = getCountry(code);
  return {
    country: c.code,
    tax: { vatRate: "", vatOnWholesale: c.vatOnWholesale, pricesIncludeVat: c.pricesIncludeVat, excises: [] },
    priceMode: c.priceMode,
    packaging: { depositMode: c.depositMode, depositInInvoice: c.depositInInvoice, presets: PACKAGING_PRESETS.slice(0, 4).map((p) => ({ code: p.code, depositPrice: 0 })) },
    rebates: { enabled: c.rebatesEnabled, rules: c.suggestedRebateRules.map((r) => r.name) },
    suppliers: [...c.suggestedSuppliers],
  };
}

const supplierCode = (name: string) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 12) || "FOUR";

/** Plan de création, indépendant de la base (testé : critère A01). */
export function buildSetupPlan(input: SetupInput) {
  const c = getCountry(input.country);
  return {
    company: {
      countryCode: c.code, legalName: input.company.legalName, shortName: input.company.shortName || null,
      taxId: input.company.taxId || null, taxIdLabel: c.taxIdLabel, tradeRegister: input.company.tradeRegister || null, tradeRegisterLabel: c.tradeRegisterLabel,
      address: input.company.address || null, phone: input.company.phone || null,
      currency: c.currency, currencyDecimals: c.currencyDecimals, secondaryCurrency: c.secondaryCurrency,
      vatOnWholesale: input.tax.vatOnWholesale, pricesIncludeVat: input.tax.pricesIncludeVat,
      priceMode: input.priceMode, depositMode: input.packaging.depositMode, depositInInvoice: input.packaging.depositInInvoice,
      rebatesEnabled: input.rebates.enabled,
    },
    vatRate: input.tax.vatRate,
    categories: DEFAULT_CATEGORIES,
    excises: input.tax.excises.filter((e) => e.value > 0),
    packagings: input.packaging.presets.flatMap((p) => {
      const preset = PACKAGING_PRESETS.find((x) => x.code === p.code);
      return preset ? [{ ...preset, depositPrice: p.depositPrice }] : [];
    }),
    rebateRules: input.rebates.enabled ? c.suggestedRebateRules.filter((r) => input.rebates.rules.includes(r.name)) : [],
    suppliers: [...new Set(input.suppliers)].map((name, i, all) => {
      const base = supplierCode(name);
      return { name, code: all.slice(0, i).some((n) => supplierCode(n) === base) ? `${base}${i + 1}` : base };
    }),
    depot: { code: "D01", name: input.depot.name },
  };
}
