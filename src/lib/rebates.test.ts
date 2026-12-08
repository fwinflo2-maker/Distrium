import { describe, expect, it } from "vitest";
import { assignLines, computePerOperation, computeRebate, periodBounds, projection, settlementStatus, type RebateLine, type RuleCalc } from "./rebates";

const v = (quantity: number, amountHT = 0) => ({ quantity, amountHT });
const tiers = [{ from: 0, value: 100 }, { from: 200, value: 150 }, { from: 500, value: 200 }];
const target: RuleCalc = { method: "target", basis: "quantity", value: 250000, target: 3000 };

describe("exemples de référence § 8.4", () => {
  it("1. par casier", () => expect(computeRebate({ method: "per_unit", basis: "quantity", value: 372 }, v(1240)).amount).toBe(461280));
  it("2. paliers par tranche", () => expect(computeRebate({ method: "tiers", basis: "quantity", value: 0, tiers, tierMode: "progressive" }, v(620)).amount).toBe(89000));
  it("3. paliers, tout le volume", () => expect(computeRebate({ method: "tiers", basis: "quantity", value: 0, tiers, tierMode: "whole" }, v(620)).amount).toBe(124000));
  it("4. objectif atteint", () => expect(computeRebate(target, v(3120)).amount).toBe(250000));
  it("4. objectif manqué avec progression", () => expect(computeRebate(target, v(2900))).toMatchObject({ amount: 0, progress: 96.7 }));
  it("5. pourcentage du CA HT", () => expect(computeRebate({ method: "percent", basis: "amount", value: 1.5 }, v(0, 4800000)).amount).toBe(72000));
});

describe("périodicité et cumul", () => {
  it("par opération : chaque document atteint ou non son palier", () =>
    expect(computePerOperation({ method: "tiers", basis: "quantity", value: 0, tiers, tierMode: "whole" }, [v(100), v(250)]).amount).toBe(100 * 100 + 250 * 150));

  const line: RebateLine = { documentId: "d", articleId: "a", supplierId: "s", categoryId: "c", customerId: "k", customerTypeId: "bar", quantity: 10, amountHT: 1000 };
  it("RG-RIS-03 : les règles s'additionnent", () => {
    const m = assignLines([line], [{ id: "1" }, { id: "2", filters: { supplierIds: ["s"] } }, { id: "3", filters: { supplierIds: ["x"] } }]);
    expect([m.get("1")!.length, m.get("2")!.length, m.get("3")!.length]).toEqual([1, 1, 0]);
  });
  it("RG-RIS-03 : une règle exclusive écarte les autres", () => {
    const m = assignLines([line], [{ id: "1" }, { id: "2", exclusive: true, filters: { customerTypeIds: ["bar"] } }]);
    expect([m.get("1")!.length, m.get("2")!.length]).toEqual([0, 1]);
  });

  it("bornes de trimestre", () => {
    const b = periodBounds("quarterly", new Date("2026-11-15T00:00:00Z"));
    expect([b.start.toISOString().slice(0, 10), b.end.toISOString().slice(0, 10)]).toEqual(["2026-10-01", "2026-12-31"]);
  });
  it("projection au rythme constaté", () =>
    expect(projection(100, new Date("2026-12-01T00:00:00Z"), new Date("2026-12-31T00:00:00Z"), new Date("2026-12-10T00:00:00Z"))).toBe(310));
  it("statut après règlement", () => expect([settlementStatus(100, 0), settlementStatus(100, 40), settlementStatus(100, 100)]).toEqual(["validated", "partially_settled", "settled"]));
});
