import { describe, expect, it } from "vitest";
import { computeLine } from "./tax";

describe("calcul de ligne", () => {
  it("prix TTC, TVA 18 % : HT = TTC ÷ 1,18 (A04)", () => {
    const r = computeLine({ quantity: 10, unitPrice: 11800, vatRate: 18, pricesIncludeVat: true, decimals: 0 });
    expect(r).toEqual({ ht: 100000, vat: 18000, tax: 0, ttc: 118000 });
  });
  it("grossiste exonéré (Centrafrique, A19) : TVA nulle", () => {
    const r = computeLine({ quantity: 5, unitPrice: 10000, vatRate: 19, pricesIncludeVat: true, vatExempt: true, decimals: 0 });
    expect(r.vat).toBe(0);
    expect(r.ttc).toBe(50000);
  });
});
