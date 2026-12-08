// Paramètres par défaut d'une entreprise (cahier des charges § 9.3), stockés dans Company.settings.
export const DEFAULT_SETTINGS = {
  sales: { creditControl: "block" as "block" | "warn", cashierMaxDiscountPct: 5, cashierPriceEdit: "down" as "yes" | "down" | "no", belowCost: "warn" as "forbid" | "warn", retailUnit: "case" as "case" | "bottle", overdueReminderDays: 30, inactiveCustomerDays: 7 },
  purchases: { valuation: "last" as "last" | "wac", storekeeperValidates: false },
  packaging: { brokenRetentionPct: 100, unreturnedAlertDays: 30 },
  cash: { singleRegister: true, cashierExpenseCap: 20000, closingGapThreshold: 1000, paymentModes: ["cash", "mobile_money", "cheque", "transfer"], mobileOperators: ["MTN", "Airtel"] },
  stock: { fridgeEnabled: true, blindInventory: true, blockSalesDuringInventory: false },
  printing: { format: "80mm" as "80mm" | "A5" | "A4", copies: 1, autoPrint: false, legalFooter: "" },
  numbering: { prefixes: { VTE: "VTE", ACH: "ACH", PAI: "PAI", RET: "RET", CES: "CES", INV: "INV", PER: "PER", DEP: "DEP", VER: "VER" } as Record<string, string> },
  security: { idleLogoutMinutes: 30 },
};
export type CompanySettings = typeof DEFAULT_SETTINGS;

export const DOC_TYPES: Record<string, string> = {
  VTE: "Ventes", ACH: "Achats et réceptions", PAI: "Paiements clients", RET: "Retours de vides", CES: "Cessions entre dépôts",
  INV: "Inventaires", PER: "Pertes", DEP: "Dépenses de caisse", VER: "Versements bancaires",
};

/** Fusionne les paramètres enregistrés avec les valeurs par défaut (les nouvelles clés prennent leur valeur par défaut). */
export function readSettings(raw: unknown): CompanySettings {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, Record<string, unknown>>;
  const out = {} as Record<string, unknown>;
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) out[k] = { ...def, ...(s[k] ?? {}) };
  const n = out.numbering as CompanySettings["numbering"];
  n.prefixes = { ...DEFAULT_SETTINGS.numbering.prefixes, ...(n.prefixes ?? {}) };
  return out as CompanySettings;
}
