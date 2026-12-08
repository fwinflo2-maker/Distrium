import { describe, expect, it } from "vitest";
import { allocate, cashExpected, checkSale, computePurchase, computeSale, countTotal, docNumber, inventoryGap, paymentStatus, returnRefund, weightedCost } from "./flows";

const base = { vatRate: 18.9, pricesIncludeVat: true, vatExempt: false, decimals: 0, depositMode: "CASH" as const, depositInInvoice: true, depositExempt: false };
const castel = { articleId: "a1", quantity: 10, unitPrice: 10300, packaging: { id: "c12", depositPrice: 3000 } };

describe("vente : calcul", () => {
  it("prix TTC : HT = TTC ÷ (1 + taux), caution ajoutée au net à payer", () => {
    const r = computeSale({ ...base, lines: [castel] });
    expect(r.ttc).toBe(103000);
    expect(r.ht).toBe(86627);
    expect(r.vat).toBe(103000 - 86627);
    expect(r.packaging).toEqual([{ packagingId: "c12", out: 10, returned: 0, net: 10, depositUnit: 3000, amount: 30000 }]);
    expect(r.net).toBe(133000);
  });
  it("vides repris : la caution porte sur le net", () => {
    const r = computeSale({ ...base, lines: [castel], packaging: [{ packagingId: "c12", returned: 4 }] });
    expect(r.packaging[0].net).toBe(6);
    expect(r.deposit).toBe(18000);
  });
  it("client exonéré ou mode échange : pas de caution, seul le solde en quantité est suivi", () => {
    expect(computeSale({ ...base, lines: [castel], depositExempt: true }).deposit).toBe(0);
    const ex = computeSale({ ...base, lines: [castel], depositMode: "EXCHANGE" });
    expect(ex.deposit).toBe(0);
    expect(ex.packaging[0].net).toBe(10);
  });
  it("caution hors facture : non ajoutée au net (RG-VTE-05)", () => {
    const r = computeSale({ ...base, lines: [castel], depositInInvoice: false });
    expect(r.deposit).toBe(0);
    expect(r.depositValue).toBe(30000);
    expect(r.net).toBe(103000);
  });
  it("grossiste sans TVA (RG-VTE-02)", () => {
    const r = computeSale({ ...base, pricesIncludeVat: false, vatExempt: true, lines: [{ ...castel, packaging: null }] });
    expect(r.vat).toBe(0);
    expect(r.ttc).toBe(103000);
  });
  it("accises par casier et en % du HT (RG-VTE-03)", () => {
    const r = computeSale({ ...base, pricesIncludeVat: false, vatRate: 0, lines: [{ articleId: "a", quantity: 2, unitPrice: 1000, taxes: [{ kind: "PER_UNIT", value: 100 }, { kind: "PERCENT", value: 10 }] }] });
    expect(r.tax).toBe(400);
    expect(r.ttc).toBe(2400);
  });
  it("avoir déduit dans la limite du net et de l'avoir disponible (RG-VTE-06)", () => {
    expect(computeSale({ ...base, lines: [castel], rebateAvailable: 5000, rebateRequested: 8000 }).rebate).toBe(5000);
    expect(computeSale({ ...base, lines: [{ ...castel, quantity: 1, packaging: null }], rebateAvailable: 50000, rebateRequested: 50000 }).net).toBe(0);
  });
  it("cession sortante : ni TVA, ni taxes, ni caution", () => {
    const r = computeSale({ ...base, noDeposit: true, lines: [{ ...castel, taxes: [{ kind: "PER_UNIT", value: 100 }] }] });
    expect(r.vat).toBe(0); expect(r.tax).toBe(0); expect(r.deposit).toBe(0); expect(r.net).toBe(103000);
  });
  it("statut de paiement", () => {
    expect(paymentStatus(1000, 0)).toBe("UNPAID");
    expect(paymentStatus(1000, 400)).toBe("PARTIAL");
    expect(paymentStatus(1000, 1000)).toBe("PAID");
    expect(paymentStatus(0, 0)).toBe("PAID");
  });
});

describe("vente : contrôles", () => {
  const ok = {
    lines: [{ name: "Castel 65 cl", quantity: 15, unitPrice: 10300, available: 12, minPrice: 10000, regulatedPrice: 10500 }],
    priceMode: "REGULATED" as const, isManager: false, customer: { status: "ACTIVE" as const, isWalkIn: false, creditLimit: 100000, outstanding: 0 },
    remaining: 0, creditControl: "block" as const, forceCredit: false, cashPayment: false, cashOpen: true, packaging: [], fmt: (n: number) => `${n} F`,
  };
  it("stock insuffisant (RG-VTE-10), message du cahier des charges", () => {
    expect(checkSale(ok).errors[0]).toBe("Stock insuffisant pour Castel 65 cl : 12 disponibles, 15 demandés.");
  });
  it("prix homologué dépassé, prix minimum (bloquant sauf gérant)", () => {
    const l = { ...ok.lines[0], quantity: 1, unitPrice: 11000 };
    expect(checkSale({ ...ok, lines: [l] }).errors.some((e) => e.includes("homologué"))).toBe(true);
    const low = { ...ok.lines[0], quantity: 1, unitPrice: 9000 };
    expect(checkSale({ ...ok, lines: [low] }).errors.length).toBe(1);
    const m = checkSale({ ...ok, lines: [low], isManager: true });
    expect(m.errors.length).toBe(0); expect(m.warnings.length).toBe(1);
  });
  it("plafond de crédit : bloquant, forçable par le gérant et tracé (RG-VTE-13)", () => {
    const l = [{ ...ok.lines[0], quantity: 1 }];
    const c = { ...ok, lines: l, remaining: 120000 };
    expect(checkSale(c).errors[0]).toContain("Plafond de crédit dépassé");
    const f = checkSale({ ...c, isManager: true, forceCredit: true });
    expect(f.errors).toEqual([]); expect(f.creditForced).toBe(true);
    expect(checkSale({ ...c, creditControl: "warn" }).errors).toEqual([]);
  });
  it("client en attente, bloqué à crédit, comptant non soldé, caisse fermée", () => {
    const l = [{ ...ok.lines[0], quantity: 1 }];
    expect(checkSale({ ...ok, lines: l, customer: { ...ok.customer, status: "PENDING" } }).errors.length).toBe(1);
    expect(checkSale({ ...ok, lines: l, remaining: 10, customer: { ...ok.customer, status: "BLOCKED" } }).errors[0]).toContain("bloqué");
    expect(checkSale({ ...ok, lines: l, remaining: 10, customer: { ...ok.customer, isWalkIn: true } }).errors[0]).toContain("comptant");
    expect(checkSale({ ...ok, lines: l, cashPayment: true, cashOpen: false }).errors[0]).toContain("caisse est fermée");
  });
  it("vides repris ≤ sortis + solde dû (RG-VTE-16)", () => {
    const l = [{ ...ok.lines[0], quantity: 1 }];
    expect(checkSale({ ...ok, lines: l, packaging: [{ name: "Casier 12", returned: 10, out: 1, balance: 8 }] }).errors[0]).toContain("n'en doit que 9");
  });
});

describe("encaissements, caisse, stock", () => {
  it("affectation de la plus ancienne à la plus récente, surplus en avoir (RG-PAI-01, 03)", () => {
    const r = allocate(25000, [{ id: "b", due: 10000, date: "2026-12-05" }, { id: "a", due: 8000, date: "2026-12-01" }, { id: "c", due: 30000, date: "2026-12-06" }]);
    expect(r.allocations).toEqual([{ saleId: "a", amount: 8000 }, { saleId: "b", amount: 10000 }, { saleId: "c", amount: 7000 }]);
    expect(r.surplus).toBe(0);
    expect(allocate(20000, [{ id: "a", due: 8000, date: "2026-12-01" }]).surplus).toBe(12000);
    expect(allocate(5000, [{ id: "a", due: 8000, date: "2026-12-01" }, { id: "b", due: 9000, date: "2026-12-02" }], 0, ["b"]).allocations).toEqual([{ saleId: "b", amount: 5000 }]);
  });
  it("comptage par coupures et solde théorique", () => {
    expect(countTotal({ "10000": 3, "5000": 1, "500": 4, coins: 250 })).toBe(37250);
    expect(cashExpected(50000, [{ amount: 103000, direction: "in" }, { amount: 15000, direction: "out" }])).toBe(138000);
  });
  it("coût moyen pondéré, achat avec frais et caution", () => {
    expect(weightedCost(10, 9000, 30, 9400)).toBe(9300);
    expect(weightedCost(-5, 9000, 10, 9400)).toBe(9400);
    const p = computePurchase({ lines: [{ qtyReceived: 100, unitPrice: 9000 }], loadingFeePerCase: 50, packaging: [{ receivedFull: 100, returnedEmpty: 80, depositUnit: 3000 }], decimals: 0 });
    expect(p).toEqual({ goods: 900000, cases: 100, loading: 5000, deposit: 60000, total: 965000 });
  });
  it("retour de vides : les cassés ne sont pas remboursés (retenue 100 %)", () => {
    expect(returnRefund([{ goodQty: 6, brokenQty: 2, depositPrice: 3000 }], 100)).toBe(18000);
    expect(returnRefund([{ goodQty: 6, brokenQty: 2, depositPrice: 3000 }], 50)).toBe(21000);
  });
  it("écart d'inventaire et numérotation", () => {
    expect(inventoryGap(120, 117, 9000)).toEqual({ qty: -3, value: -27000 });
    expect(docNumber("VTE", "D01", 2026, 123)).toBe("VTE-D01-2026-000123");
  });
});
