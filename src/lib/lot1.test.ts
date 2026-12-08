import { describe, expect, it } from "vitest";
import { checkArticlePrices, nextCustomerCode, normalizePhone, priceChanges, resolvePrice } from "./catalog";
import { buildSetupPlan, defaultsFor, setupSchema } from "./setup";
import { rightsOf, ROLE_RIGHTS } from "./permissions";
import { readSettings } from "./settings";

const base = { purchasePrice: 8000, wholesalePrice: 9500, retailPrice: 10000, minPrice: 9000, regulatedPrice: 10000, typePrices: [] };

describe("prix des articles (RG-ART-01, RG-ART-02)", () => {
  it("accepte des prix cohérents", () => {
    expect(checkArticlePrices(base, "REGULATED")).toEqual({ errors: {}, warnings: [] });
  });
  it("refuse un prix de gros sous le prix minimum", () => {
    expect(checkArticlePrices({ ...base, wholesalePrice: 8500 }, "FREE").errors.wholesalePrice).toMatch(/prix minimum/);
  });
  it("avertit si le prix de gros est sous le prix d'achat", () => {
    const r = checkArticlePrices({ ...base, minPrice: null, wholesalePrice: 7500 }, "FREE");
    expect(r.errors).toEqual({});
    expect(r.warnings[0]).toMatch(/inférieur au prix d'achat/);
  });
  it("en mode homologué, exige le prix homologué et le plafonne partout", () => {
    expect(checkArticlePrices({ ...base, regulatedPrice: null }, "REGULATED").errors.regulatedPrice).toBeTruthy();
    const r = checkArticlePrices({ ...base, retailPrice: 10500, typePrices: [{ label: "Bar", price: 10200 }] }, "REGULATED");
    expect(r.errors.retailPrice).toBeTruthy();
    expect(r.errors.typePrices).toMatch(/Bar/);
  });
  it("en mode libre, le prix homologué ne plafonne rien", () => {
    expect(checkArticlePrices({ ...base, retailPrice: 12000 }, "FREE").errors).toEqual({});
  });
});

describe("prix appliqué selon le type de client", () => {
  const a = { wholesalePrice: 9500, retailPrice: 10000 };
  it("prix spécifique d'abord", () => expect(resolvePrice(a, { usesWholesalePrice: true }, 9200)).toBe(9200));
  it("prix de gros pour un bar", () => expect(resolvePrice(a, { usesWholesalePrice: true })).toBe(9500));
  it("prix de détail pour un particulier", () => expect(resolvePrice(a, { usesWholesalePrice: false })).toBe(10000));
});

describe("historique des prix (RG-ART-03)", () => {
  it("ne garde que les champs modifiés", () => {
    expect(priceChanges({ purchasePrice: 8000, wholesalePrice: 9500 }, { purchasePrice: 8000, wholesalePrice: 9700 }))
      .toEqual([{ field: "wholesalePrice", oldValue: 9500, newValue: 9700 }]);
  });
});

describe("clients", () => {
  it("numérote CLI-00001, CLI-00043", () => {
    expect(nextCustomerCode(null)).toBe("CLI-00001");
    expect(nextCustomerCode("CLI-00042")).toBe("CLI-00043");
  });
  it("met le téléphone au format du pays", () => {
    expect(normalizePhone("06 600 00 00", "+242")).toEqual({ value: "+242 06 600 00 00" });
    expect(normalizePhone("+242066000000", "+242")).toEqual({ value: "+242 06 600 00 00" });
    expect(normalizePhone("+237 6 99 00 00 00", "+242")).toHaveProperty("error");
    expect(normalizePhone("123", "+242")).toHaveProperty("error");
  });
});

describe("assistant d'installation", () => {
  const input = (country: string) => setupSchema.parse({
    ...defaultsFor(country), tax: { ...defaultsFor(country).tax, vatRate: 18 },
    company: { legalName: "Boissons SARL" }, depot: { name: "Dépôt central", adminName: "Awa Ngoma" },
  });

  it("A01 : Congo → XAF, prix homologués, ristournes désactivées", () => {
    const p = buildSetupPlan(input("CG"));
    expect(p.company.currency).toBe("XAF");
    expect(p.company.priceMode).toBe("REGULATED");
    expect(p.company.rebatesEnabled).toBe(false);
    expect(p.company.depositMode).toBe("LOAN");
    expect(p.suppliers.map((s) => s.code)).toEqual(["BRASCO", "BRALICO"]);
    expect(p.rebateRules).toEqual([]);
  });
  it("A19 (profil) : Centrafrique → pas de TVA sur les ventes en gros", () => {
    expect(buildSetupPlan(input("CF")).company.vatOnWholesale).toBe(false);
  });
  it("Cameroun → règle de ristourne suggérée, NIU", () => {
    const p = buildSetupPlan(input("CM"));
    expect(p.rebateRules).toHaveLength(1);
    expect(p.company.taxIdLabel).toBe("NIU");
  });
  it("la TVA n'est jamais préremplie et reste obligatoire", () => {
    expect(defaultsFor("CM").tax.vatRate).toBe("");
    expect(setupSchema.safeParse({ ...input("CM"), tax: { ...input("CM").tax, vatRate: "" } }).success).toBe(false);
  });
});

describe("droits", () => {
  it("un profil personnalisé remplace les droits du rôle", () => {
    expect(rightsOf("CASHIER", ["catalog.read", "inconnu"]).has("catalog.read")).toBe(true);
    expect(rightsOf("CASHIER", ["catalog.read"]).has("customers.create")).toBe(false);
  });
  it("le caissier ne voit ni les prix d'achat ni la configuration", () => {
    expect(ROLE_RIGHTS.CASHIER).not.toContain("costs.read");
    expect(ROLE_RIGHTS.CASHIER).not.toContain("settings.read");
  });
  it("seul l'administrateur modifie la configuration et les utilisateurs", () => {
    for (const [role, r] of Object.entries(ROLE_RIGHTS)) {
      expect(r.includes("settings.write")).toBe(role === "ADMIN");
      expect(r.includes("users.write")).toBe(role === "ADMIN");
    }
  });
});

describe("paramètres", () => {
  it("complète les paramètres enregistrés avec les valeurs par défaut", () => {
    const s = readSettings({ sales: { cashierMaxDiscountPct: 10 } });
    expect(s.sales.cashierMaxDiscountPct).toBe(10);
    expect(s.sales.creditControl).toBe("block");
    expect(s.numbering.prefixes.VTE).toBe("VTE");
  });
});
