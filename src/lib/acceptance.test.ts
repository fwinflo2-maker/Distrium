// Critères d'acceptation A01 à A20 (cahier des charges § 16), joués sur la base de test.
// A21 (coupure sur l'application de bureau) se vérifie à l'écran.
import { afterAll, describe, expect, it } from "vitest";
import { prisma, tenantDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { priceRefusal } from "@/lib/flows";
import { computeRebate } from "@/lib/rebates";
import { buildSetupPlan, defaultsFor, setupSchema } from "@/lib/setup";
import { settleInGoods } from "@/lib/services/rebateGoods";
import { assertDateOpen, closeCashSession, recordPayment, type Tx } from "@/lib/services/ledger";
import { saveDraft, validateSale, type SaleDraftInput } from "@/lib/services/sales";
import { savePurchaseDraft, unvalidatePurchase, validatePurchase } from "@/lib/services/purchases";
import { saveReturn } from "@/lib/services/packaging";
import { createInventory, saveCounts, validateInventory } from "@/lib/services/stock";
import { calculatePeriod, validateStatement } from "@/lib/services/rebates";
import { closeTour, deliverStop, loadTour, saveTour, versionOf } from "@/lib/services/deliveries";
import { alertsFor } from "@/lib/services/alerts";
import { REPORTS } from "@/lib/services/reports";
import { workDate } from "@/lib/services/dashboard";

const tx = <T,>(f: (t: Tx) => Promise<T>) => prisma.$transaction(f, { timeout: 30_000 });
const num = (v: unknown) => Number(v);
const run = `${Date.now().toString(36)}`.slice(-6).toUpperCase();
let seq = 0;

/** Une entreprise neuve, avec un dépôt, un article consigné, un bar et une caisse ouverte. */
async function makeCompany(country = "CG", over: Record<string, unknown> = {}, vat = 18) {
  const d = defaultsFor(country);
  const plan = buildSetupPlan(setupSchema.parse({ ...d, company: { legalName: "Essai SARL" }, tax: { ...d.tax, vatRate: vat }, depot: { name: "Dépôt central", adminName: "Chef" } }));
  const tenant = await prisma.tenant.create({ data: { code: `T${run}${++seq}`, name: "Essai", setupCompleted: true } });
  const tid = tenant.id;
  await prisma.company.create({ data: { ...plan.company, tenantId: tid, settings: {}, depositMode: "CASH", depositInInvoice: true, pricesIncludeVat: true, ...over } });
  await prisma.vatRate.create({ data: { tenantId: tid, rate: vat, validFrom: new Date("2020-01-01") } });
  const depot = await prisma.depot.create({ data: { tenantId: tid, code: "D01", name: "Dépôt central" } });
  const user = await prisma.user.create({ data: { tenantId: tid, login: "gerant", name: "Gérant", role: "MANAGER", allDepots: true, passwordHash: "-" } });
  const category = await prisma.category.create({ data: { tenantId: tid, name: "Bière" } });
  const supplier = await prisma.supplier.create({ data: { tenantId: tid, code: "BRASCO", name: "Brasco", loadingFee: 50 } });
  const crate = await prisma.packaging.create({ data: { tenantId: tid, code: "CAS", name: "Casier 12 × 65 cl", type: "CRATE", depositPrice: 3000 } });
  const article = await prisma.article.create({ data: { tenantId: tid, code: "CASTEL", name: "Castel 65 cl", categoryId: category.id, supplierId: supplier.id, packagingId: crate.id, purchasePrice: 7000, wholesalePrice: 11_800, regulatedPrice: 11_800 } });
  const barType = await prisma.customerType.create({ data: { tenantId: tid, code: "BAR", name: "Bar" } });
  const bar = await makeCustomer(tid, barType.id);
  const cash = await prisma.cashSession.create({ data: { tenantId: tid, depotId: depot.id, userId: user.id, openingFloat: 100_000 } });
  return { tid, depot: depot.id, uid: user.id, article: article.id, supplier: supplier.id, crate: crate.id, category: category.id, barType: barType.id, bar, cash: cash.id };
}
type Co = Awaited<ReturnType<typeof makeCompany>>;

async function makeCustomer(tid: string, typeId: string, creditLimit = 10_000_000) {
  const c = await prisma.customer.create({ data: { tenantId: tid, code: `CLI-${++seq}`, name: `Client ${seq}`, phone: "+242060000000", customerTypeId: typeId, creditLimit } });
  return c.id;
}
const setStock = (c: Co, quantity: number) => prisma.stock.upsert({ where: { depotId_articleId: { depotId: c.depot, articleId: c.article } }, create: { tenantId: c.tid, depotId: c.depot, articleId: c.article, quantity }, update: { quantity } });
const stockOf = async (c: Co) => num((await prisma.stock.findFirst({ where: { depotId: c.depot, articleId: c.article } }))?.quantity ?? 0);
const emptiesOf = async (c: Co) => num((await prisma.packagingStock.findFirst({ where: { depotId: c.depot, packagingId: c.crate } }))?.empties ?? 0);
const balanceOf = async (customerId: string) => num((await prisma.customerPackagingBalance.findFirst({ where: { customerId } }))?.quantity ?? 0);
const saleOf = (id: string) => prisma.sale.findUniqueOrThrow({ where: { id }, include: { lines: true } });

const draft = (c: Co, quantity: number, o: { customerId?: string; price?: number; returned?: number; isOrder?: boolean } = {}): SaleDraftInput => ({
  depotId: c.depot, date: workDate(), customerId: o.customerId ?? c.bar, kind: "NORMAL", delivery: false, isOrder: !!o.isOrder, rebate: 0,
  lines: [{ articleId: c.article, quantity, unitPrice: o.price ?? 11_800, discountPct: 0 }],
  packaging: o.returned ? [{ packagingId: c.crate, returned: o.returned }] : [],
});
const validate = (c: Co, id: string, o: { isManager?: boolean; forceCredit?: boolean } = {}) =>
  tx((t) => validateSale(t, c.tid, id, { userId: c.uid, isManager: !!o.isManager, forceCredit: !!o.forceCredit, confirm: true }));
async function sell(c: Co, quantity: number, o: Parameters<typeof draft>[2] = {}) {
  const id = await tx((t) => saveDraft(t, c.tid, c.uid, null, draft(c, quantity, o)));
  await validate(c, id);
  return id;
}

afterAll(() => prisma.$disconnect());

describe("Critères d'acceptation (§ 16)", () => {
  it("A01 : Congo à l'installation : XAF, prix homologués, ristournes désactivées", () => {
    const d = defaultsFor("CG");
    const plan = buildSetupPlan(setupSchema.parse({ ...d, company: { legalName: "Essai" }, tax: { ...d.tax, vatRate: 18 }, depot: { name: "Central", adminName: "Chef" } }));
    expect(plan.company).toMatchObject({ currency: "XAF", priceMode: "REGULATED", rebatesEnabled: false });
  });

  it("A02 puis A03 : réception de 100 casiers avec 80 vides rendus, puis annulation", async () => {
    const c = await makeCompany();
    await setStock(c, 5);
    await prisma.packagingStock.create({ data: { tenantId: c.tid, depotId: c.depot, packagingId: c.crate, empties: 90 } });
    const id = await tx((t) => savePurchaseDraft(t, c.tid, c.uid, null, { depotId: c.depot, date: workDate(), supplierId: c.supplier, lines: [{ articleId: c.article, qtyOrdered: 100, qtyReceived: 100, unitPrice: 7000 }], packaging: [{ packagingId: c.crate, returnedEmpty: 80, receivedFull: 100 }] }));
    await tx((t) => validatePurchase(t, c.tid, id, c.uid, true));
    expect(await stockOf(c)).toBe(105);
    expect(await emptiesOf(c)).toBe(10);
    expect(num((await prisma.purchase.findUniqueOrThrow({ where: { id } })).loadingFees)).toBe(5000);
    await tx((t) => unvalidatePurchase(t, c.tid, id));
    expect(await stockOf(c)).toBe(5);
    expect(await emptiesOf(c)).toBe(90);
  });

  it("A04 : 10 casiers, 4 vides repris : caution 18 000 F, HT = TTC ÷ 1,18, solde + 6", async () => {
    const c = await makeCompany();
    await setStock(c, 50);
    const s = await saleOf(await sell(c, 10, { returned: 4 }));
    expect(num(s.depositAmount)).toBe(18_000);
    expect(num(s.totalTTC)).toBe(118_000);
    expect(num(s.totalHT)).toBe(100_000);
    expect(await balanceOf(c.bar)).toBe(6);
  });

  it("A05 : 15 casiers demandés pour 12 en stock : blocage avec le message prévu", async () => {
    const c = await makeCompany();
    await setStock(c, 12);
    await expect(sell(c, 15)).rejects.toThrow("Stock insuffisant pour Castel 65 cl : 12 disponibles, 15 demandés.");
    expect(await stockOf(c)).toBe(12);
  });

  it("A06 : vente au-dessus du prix homologué : blocage", async () => {
    const c = await makeCompany();
    await setStock(c, 10);
    await expect(sell(c, 1, { price: 12_000 })).rejects.toThrow(/homologué/);
  });

  it("A07 : 20 000 puis 30 000 sur une vente de 50 000 : payée, deux paiements conservés", async () => {
    const c = await makeCompany("CG", { depositInInvoice: false });
    await setStock(c, 10);
    const id = await sell(c, 5, { price: 10_000 });
    for (const amount of [20_000, 30_000])
      await tx((t) => recordPayment(t, { tid: c.tid, depotId: c.depot, customerId: c.bar, amount, mode: "cash", date: workDate(), userId: c.uid, decimals: 0 }));
    const s = await saleOf(id);
    expect([s.paymentStatus, num(s.paid)]).toEqual(["PAID", 50_000]);
    expect(await prisma.payment.count({ where: { tenantId: c.tid, status: "VALIDATED" } })).toBe(2);
  });

  it("A08 : 80 000 pour une dette de 50 000 : vente soldée et avoir de 30 000", async () => {
    const c = await makeCompany("CG", { depositInInvoice: false });
    await setStock(c, 10);
    const id = await sell(c, 5, { price: 10_000 });
    await tx((t) => recordPayment(t, { tid: c.tid, depotId: c.depot, customerId: c.bar, amount: 80_000, mode: "cash", date: workDate(), userId: c.uid, decimals: 0 }));
    expect((await saleOf(id)).paymentStatus).toBe("PAID");
    expect(num((await prisma.customer.findUniqueOrThrow({ where: { id: c.bar } })).creditBalance)).toBe(30_000);
  });

  it("A09 puis A10 : retour impossible au-delà du dû, puis 5 bons et 1 cassé", async () => {
    const c = await makeCompany();
    await setStock(c, 10);
    await sell(c, 6);
    const give = (goodQty: number, brokenQty: number) => tx((t) => saveReturn(t, c.tid, c.uid, { depotId: c.depot, customerId: c.bar, refundMode: "cash", lines: [{ packagingId: c.crate, goodQty, brokenQty }] }));
    await expect(give(10, 0)).rejects.toThrow("Ce client ne doit que 6 casiers");
    expect((await give(5, 1)).refund).toBe(15_000);
    expect(await balanceOf(c.bar)).toBe(0);
    expect(num((await prisma.packagingBreakage.findFirstOrThrow({ where: { tenantId: c.tid } })).quantity)).toBe(1);
  });

  it("A11 : plafond de crédit bloquant, que le gérant peut forcer (tracé)", async () => {
    const c = await makeCompany();
    await setStock(c, 20);
    const small = await makeCustomer(c.tid, c.barType, 20_000);
    const id = await tx((t) => saveDraft(t, c.tid, c.uid, null, draft(c, 10, { customerId: small })));
    await expect(validate(c, id)).rejects.toThrow(/plafond/i);
    expect((await validate(c, id, { isManager: true, forceCredit: true })).creditForced).toBe(true);
    expect((await prisma.sale.findUniqueOrThrow({ where: { id } })).creditForcedBy).toBe(c.uid);
  });

  it("A12 : les cinq exemples du § 8.4", () => {
    const v = (quantity: number, amountHT = 0) => ({ quantity, amountHT });
    const tiers = [{ from: 0, value: 100 }, { from: 200, value: 150 }, { from: 500, value: 200 }];
    expect(computeRebate({ method: "per_unit", basis: "quantity", value: 372 }, v(1240)).amount).toBe(461_280);
    expect(computeRebate({ method: "tiers", basis: "quantity", value: 0, tiers, tierMode: "progressive" }, v(620)).amount).toBe(89_000);
    expect(computeRebate({ method: "tiers", basis: "quantity", value: 0, tiers, tierMode: "whole" }, v(620)).amount).toBe(124_000);
    const target = { method: "target" as const, basis: "quantity" as const, value: 250_000, target: 3000 };
    expect(computeRebate(target, v(3120)).amount).toBe(250_000);
    expect(computeRebate(target, v(2900))).toMatchObject({ amount: 0, progress: 96.7 });
    expect(computeRebate({ method: "percent", basis: "amount", value: 1.5 }, v(0, 4_800_000)).amount).toBe(72_000);
  });

  it("A13 : changer le barème ne modifie pas un relevé validé", async () => {
    const c = await makeCompany("CM");
    await setStock(c, 50);
    await sell(c, 10);
    const rule = await prisma.rebateRule.create({ data: { tenantId: c.tid, name: "Par casier", direction: "granted", method: "per_unit", basis: "quantity", value: 372, period: "monthly", startDate: new Date("2020-01-01") } });
    await tx((t) => calculatePeriod(t, c.tid, "granted", workDate()));
    const st = await prisma.rebateStatement.findFirstOrThrow({ where: { tenantId: c.tid } });
    await tx((t) => validateStatement(t, c.tid, st.id, c.uid));
    await prisma.rebateRule.update({ where: { id: rule.id }, data: { value: 500 } });
    await tx((t) => calculatePeriod(t, c.tid, "granted", workDate()));
    const after = await prisma.rebateStatement.findMany({ where: { tenantId: c.tid } });
    expect(after.map((x) => [x.status, num(x.amount)])).toEqual([["validated", 3720]]);
  });

  it("A14 : écart de caisse de 2 500 F : motif obligatoire et alerte au gérant", async () => {
    const c = await makeCompany();
    const close = (reason: string) => tx((t) => closeCashSession(t, c.tid, c.cash, { counted: 97_500, reason, countDetail: {} }));
    expect(await close("")).toMatchObject({ needReason: true, diff: -2500 });
    expect((await prisma.cashSession.findUniqueOrThrow({ where: { id: c.cash } })).closedAt).toBeNull();
    expect((await close("Erreur de rendu monnaie")).needReason).toBe(false);
    const alerts = await alertsFor({ tid: c.tid, uid: c.uid, role: "MANAGER", depotId: null, allDepots: true });
    expect(alerts.some((a) => a.key === "gap")).toBe(true);
  });

  it("A15 : 3 casiers manquants à l'inventaire : ajustement −3 et valeur au prix d'achat dans R09", async () => {
    const c = await makeCompany();
    await setStock(c, 40);
    const inv = await tx((t) => createInventory(t, c.tid, c.uid, { depotId: c.depot, target: "articles" }));
    const line = await prisma.inventoryLine.findFirstOrThrow({ where: { inventoryId: inv.id } });
    await tx((t) => saveCounts(t, c.tid, inv.id, { [line.id]: 37 }));
    await tx((t) => validateInventory(t, c.tid, inv.id, c.uid));
    expect(await stockOf(c)).toBe(37);
    const today = workDate();
    const data = await REPORTS.find((r) => r.code === "R09")!.run!({ ctx: { db: tenantDb(c.tid) } as never, from: today, to: new Date(today.getTime() + 86_400_000), depot: {}, userId: null, today });
    expect(data.rows[0].slice(-2)).toEqual([-3, -21_000]);
  });

  it("A16 : un caissier ne peut pas augmenter un prix", () => {
    expect(priceRefusal("down", 12_000, 11_800, "Castel")).toMatch(/augmenter/);
    expect(priceRefusal("down", 11_000, 11_800, "Castel")).toBeNull();
  });

  it("A17 : le magasinier n'a pas accès aux ventes", () => {
    expect(can("STOREKEEPER", "sales")).toBe(false);
    expect(can("CASHIER", "sales")).toBe(true);
  });

  it("A18 : 3 livraisons envoyées au retour (deux fois) : 3 ventes, encaissements et vides enregistrés", async () => {
    const c = await makeCompany();
    await setStock(c, 30);
    const truck = await prisma.depot.create({ data: { tenantId: c.tid, code: "V01", name: "Camion", isVehicle: true } });
    const vehicle = await prisma.vehicle.create({ data: { tenantId: c.tid, name: "Camion", plate: "BZ-1", stockDepotId: truck.id } });
    const customers = [c.bar, await makeCustomer(c.tid, c.barType), await makeCustomer(c.tid, c.barType)];
    const saleIds: string[] = [];
    for (const customerId of customers) saleIds.push(await tx((t) => saveDraft(t, c.tid, c.uid, null, draft(c, 5, { customerId, isOrder: true }))));
    const tourId = await tx((t) => saveTour(t, c.tid, c.uid, null, { depotId: c.depot, date: workDate(), vehicleId: vehicle.id, driverId: c.uid, saleIds }));
    await tx((t) => loadTour(t, c.tid, c.uid, tourId));
    const stops = await prisma.tourStop.findMany({ where: { tourId }, orderBy: { position: "asc" } });
    // Le téléphone a préparé ses saisies hors ligne, avec la version de la commande téléchargée au dépôt.
    const queue = [];
    for (const [i, stop] of stops.entries()) {
      const sale = await saleOf(stop.saleId);
      queue.push({ stopId: stop.id, clientRef: `ref-hors-ligne-${i}`, version: versionOf(sale), delivered: [{ articleId: c.article, qty: 5 }], empties: [{ packagingId: c.crate, qty: 2 }], collected: num(sale.totalDue), payMode: "cash" });
    }
    for (const item of [...queue, ...queue]) await tx((t) => deliverStop(t, c.tid, c.uid, item));
    const expected = queue.reduce((s, q) => s + q.collected, 0);
    await tx((t) => closeTour(t, c.tid, c.uid, tourId, expected, null));
    const sales = await prisma.sale.findMany({ where: { id: { in: saleIds } } });
    expect(sales.map((s) => [s.status, s.paymentStatus])).toEqual(Array(3).fill(["VALIDATED", "PAID"]));
    expect(await prisma.payment.count({ where: { tenantId: c.tid } })).toBe(3);
    expect(await emptiesOf(c)).toBe(6);
    for (const id of customers) expect(await balanceOf(id)).toBe(3);
    expect(await stockOf(c)).toBe(15);
  });

  it("A19 : Centrafrique, vente à un grossiste : TVA nulle", async () => {
    const c = await makeCompany("CF", { vatOnWholesale: defaultsFor("CF").tax.vatOnWholesale }, 19);
    await setStock(c, 10);
    const type = await prisma.customerType.create({ data: { tenantId: c.tid, code: "GROS", name: "Grossiste", isWholesale: true } });
    const s = await saleOf(await sell(c, 2, { customerId: await makeCustomer(c.tid, type.id) }));
    expect(num(s.totalVAT)).toBe(0);
  });

  it("A20 : Congo et Cameroun sur le même serveur : données, TVA et devise séparées", async () => {
    const cg = await makeCompany("CG", {}, 18);
    const cm = await makeCompany("CM", {}, 19.25);
    await setStock(cg, 5);
    await setStock(cm, 5);
    const a = await sell(cg, 1);
    const b = await sell(cm, 1);
    expect((await tenantDb(cg.tid).sale.findMany()).map((s) => s.id)).toEqual([a]);
    expect((await tenantDb(cm.tid).sale.findMany()).map((s) => s.id)).toEqual([b]);
    expect(await tenantDb(cg.tid).sale.findFirst({ where: { id: b } })).toBeNull();
    expect(await tenantDb(cg.tid).customer.findFirst({ where: { id: cm.bar } })).toBeNull();
    expect(num((await saleOf(a)).totalHT)).toBe(10_000);
    expect(num((await saleOf(b)).totalHT)).toBe(Math.round(11_800 / 1.1925));
    expect((await tenantDb(cm.tid).company.findFirstOrThrow()).currency).toBe("XAF");
  });
});

describe("Règles complémentaires", () => {
  it("RG-DOC-07 : avant la dernière clôture, seul le gérant saisit", async () => {
    const c = await makeCompany();
    await tx((t) => closeCashSession(t, c.tid, c.cash, { counted: 100_000, reason: "", countDetail: {} }));
    const yesterday = new Date(workDate().getTime() - 86_400_000);
    await expect(tx((t) => assertDateOpen(t, c.tid, c.depot, yesterday, false))).rejects.toThrow(/gérant/);
    await tx((t) => assertDateOpen(t, c.tid, c.depot, yesterday, true));
    await tx((t) => assertDateOpen(t, c.tid, c.depot, workDate(), false));
  });

  it("RG-RIS-05 : ristourne réglée en marchandise par une vente à 0", async () => {
    const c = await makeCompany("CM", { depositInInvoice: false });
    await setStock(c, 50);
    await sell(c, 20);
    await prisma.rebateRule.create({ data: { tenantId: c.tid, name: "Par casier", direction: "granted", method: "per_unit", basis: "quantity", value: 1180, period: "monthly", startDate: new Date("2020-01-01") } });
    await tx((t) => calculatePeriod(t, c.tid, "granted", workDate()));
    const st = await prisma.rebateStatement.findFirstOrThrow({ where: { tenantId: c.tid } });
    await tx((t) => validateStatement(t, c.tid, st.id, c.uid));
    const r = await tx((t) => settleInGoods(t, c.tid, c.uid, st.id, { depotId: c.depot, articleId: c.article, qty: 2 }));
    expect(r.value).toBe(23_600);
    expect(num((await saleOf(r.saleId)).totalTTC)).toBe(0);
    expect(await stockOf(c)).toBe(28);
    expect((await prisma.rebateStatement.findUniqueOrThrow({ where: { id: st.id } })).status).toBe("settled");
  });
});
