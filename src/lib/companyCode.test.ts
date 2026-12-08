import { describe, expect, it } from "vitest";
import { companyCodeFromName, freeCompanyCode } from "./companyCode";

describe("code entreprise", () => {
  it("prend les initiales, sans accents, articles ni forme juridique", () => {
    expect(companyCodeFromName("Aux Boissons du Fleuve Distribution")).toBe("ABFD");
    expect(companyCodeFromName("Établissements Mbemba & Fils SARL")).toBe("EMF");
  });
  it("complète les noms courts à trois caractères", () => {
    expect(companyCodeFromName("Boissons du Fleuve")).toBe("BFL");
    expect(companyCodeFromName("Distrium")).toBe("DIS");
    expect(companyCodeFromName("Jo")).toBe("JOX");
  });
  it("ajoute un numéro quand le code est pris", async () => {
    const used = new Set(["ABF", "ABF2"]);
    expect(await freeCompanyCode("ABF", async (c) => used.has(c))).toBe("ABF3");
  });
});
