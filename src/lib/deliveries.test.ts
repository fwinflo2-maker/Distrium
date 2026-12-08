import { describe, expect, it } from "vitest";
import { capacityWarning, cashReconciliation, loadTotals, orderVersion, stopStatus } from "./deliveries";

describe("tournées", () => {
  const a = { articleId: "a", qty: 10 };
  it("chargement : somme par article", () => expect(loadTotals([{ lines: [a] }, { lines: [a, { articleId: "b", qty: 2 }] }])).toEqual([{ articleId: "a", qty: 20 }, { articleId: "b", qty: 2 }]));
  it("RG-LIV-01 : capacité", () => {
    expect(capacityWarning(120, 100)).toContain("dépasse");
    expect(capacityWarning(100, 100)).toBeNull();
  });
  it("statut d'un arrêt", () => {
    expect(stopStatus([a], [a])).toBe("delivered");
    expect(stopStatus([a], [{ articleId: "a", qty: 4 }])).toBe("partial");
    expect(stopStatus([a], [{ articleId: "a", qty: 0 }])).toBe("refused");
  });
  it("RG-MOB-04 : une commande modifiée change d'empreinte", () => {
    const l = [{ articleId: "a", quantity: 10, unitPrice: 5 }];
    expect(orderVersion("DRAFT", l)).not.toBe(orderVersion("DRAFT", [{ ...l[0], quantity: 8 }]));
  });
  it("rapprochement : seules les espèces sont à remettre", () =>
    expect(cashReconciliation([{ collected: 5000, payMode: "cash" }, { collected: 3000, payMode: "mobile_money" }], 4500)).toEqual({ expected: 5000, handed: 4500, gap: -500 }));
});
