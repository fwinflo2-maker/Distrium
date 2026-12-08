/**
 * Données de démonstration (cahier des charges § 15).
 * Entreprise « DEMO » au Congo, 2 dépôts, 7 utilisateurs, 2 fournisseurs, 20 articles, 4 emballages,
 * 30 clients, 3 mois d'activité, 3 règles de ristourne.
 * Usage : npm run db:seed   (efface puis recrée l'entreprise DEMO)
 */
import { PrismaClient, Prisma, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_SETTINGS } from "../src/lib/settings";

const prisma = new PrismaClient();
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "Distrium2026!";

// générateur déterministe
let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

function workDate(d = new Date()) {
  const l = new Date(d.getTime() + 3600_000);
  return new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate()));
}
const addDays = (d: Date, k: number) => new Date(d.getTime() + k * 86400_000);

async function wipe(tenantId: string) {
  const t = { tenantId };
  await prisma.paymentAllocation.deleteMany({ where: { payment: t } });
  await prisma.payment.deleteMany({ where: t });
  await prisma.saleLine.deleteMany({ where: { sale: t } });
  await prisma.salePackaging.deleteMany({ where: { sale: t } });
  await prisma.sale.deleteMany({ where: t });
  await prisma.purchaseLine.deleteMany({ where: { purchase: t } });
  await prisma.purchasePackaging.deleteMany({ where: { purchase: t } });
  await prisma.purchase.deleteMany({ where: t });
  await prisma.packagingReturnLine.deleteMany({ where: { ret: t } });
  for (const m of ["packagingReturn", "stockMovement", "stockSnapshot", "stock", "packagingStock", "packagingMovement", "customerPackagingBalance",
    "cashEntry", "cashSession", "rebateStatement", "rebateRule", "notification", "auditLog", "documentSequence", "articlePrice", "priceHistory",
    "customer", "article", "customerType", "packaging", "supplier", "tax", "category", "vatRate", "exchangeRate", "apiToken", "user", "customRole", "depot", "company"] as const) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (prisma as any)[m].deleteMany({ where: t });
  }
  await prisma.tenant.delete({ where: { id: tenantId } });
}

async function main() {
  const existing = await prisma.tenant.findUnique({ where: { code: "DEMO" } });
  if (existing) await wipe(existing.id);

  const tenant = await prisma.tenant.create({
    data: { code: "DEMO", name: "Dépôt de démonstration", plan: "pro", maxDepots: 3, maxUsers: 15, setupCompleted: true, subscriptionEndsAt: addDays(new Date(), 365) },
  });
  const T = tenant.id;

  await prisma.company.create({
    data: {
      tenantId: T, countryCode: "CG", legalName: "Boissons du Fleuve SARL", shortName: "Boissons du Fleuve", taxId: "M2026000123456", taxIdLabel: "NIU",
      tradeRegister: "CG-BZV-01-2026-B12-00042", address: "Avenue de la Paix, Poto-Poto, Brazzaville", phone: "+242 06 600 00 00",
      currency: "XAF", currencyDecimals: 0, vatOnWholesale: true, pricesIncludeVat: true, priceMode: "REGULATED", depositMode: "LOAN",
      depositInInvoice: true, rebatesEnabled: true, settings: DEFAULT_SETTINGS as unknown as Prisma.InputJsonValue,
    },
  });
  await prisma.vatRate.create({ data: { tenantId: T, rate: 18.9, validFrom: new Date(Date.UTC(2020, 0, 1)) } });

  const d1 = await prisma.depot.create({ data: { tenantId: T, code: "D01", name: "Brazzaville Poto-Poto" } });
  const d2 = await prisma.depot.create({ data: { tenantId: T, code: "D02", name: "Brazzaville Bacongo" } });

  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const people: [string, string, Role, string | null, boolean][] = [
    ["admin", "Grâce Mabiala", "ADMIN", null, true],
    ["gerant", "Florent Okemba", "MANAGER", d1.id, true],
    ["caissier", "Merveille Ngoma", "CASHIER", d1.id, false],
    ["magasinier", "Junior Mavoungou", "STOREKEEPER", d1.id, false],
    ["commercial", "Prisca Loubaki", "SALES", d1.id, false],
    ["livreur", "Ulrich Bouanga", "DRIVER", d1.id, false],
    ["comptable", "Christelle Itoua", "ACCOUNTANT", null, true],
  ];
  const users: Record<string, string> = {};
  for (const [login, name, role, depotId, allDepots] of people) {
    const u = await prisma.user.create({ data: { tenantId: T, login, name, role, depotId, allDepots, passwordHash: hash } });
    users[login] = u.id;
  }

  const cats: Record<string, string> = {};
  for (const name of ["Bière", "Boisson gazeuse", "Eau", "Jus", "Vin", "Spiritueux", "Alcool mix", "Énergisante"]) {
    cats[name] = (await prisma.category.create({ data: { tenantId: T, name } })).id;
  }
  const pk = {
    c12: await prisma.packaging.create({ data: { tenantId: T, code: "CAS12-65", name: "Casier 12 × 65 cl", type: "CRATE", depositPrice: 3000 } }),
    c24: await prisma.packaging.create({ data: { tenantId: T, code: "CAS24-33", name: "Casier 24 × 33 cl", type: "CRATE", depositPrice: 3500 } }),
    c20: await prisma.packaging.create({ data: { tenantId: T, code: "CAS20-30", name: "Casier 20 × 30 cl", type: "CRATE", depositPrice: 2500 } }),
    fut: await prisma.packaging.create({ data: { tenantId: T, code: "FUT30", name: "Fût 30 L", type: "KEG", depositPrice: 25000 } }),
  };
  const brasco = await prisma.supplier.create({ data: { tenantId: T, code: "BRASCO", name: "Brasco", phone: "+242 05 500 00 00", paymentDays: 14, minOrderQty: 50, loadingFee: 0 } });
  const bralico = await prisma.supplier.create({ data: { tenantId: T, code: "BRALICO", name: "Bralico", phone: "+242 05 511 00 00", paymentDays: 7, minOrderQty: 30, loadingFee: 0 } });

  const types: Record<string, string> = {};
  for (const [code, name, wholesale] of [["bar", "Bar", false], ["grossiste", "Grossiste", true], ["restaurant", "Restaurant", false], ["particulier", "Particulier", false], ["revendeur", "Revendeur", false]] as const) {
    types[code] = (await prisma.customerType.create({ data: { tenantId: T, code, name, isWholesale: wholesale, usesWholesalePrice: code !== "particulier" } })).id;
  }

  // 20 articles (noms génériques ; prix indicatifs en F CFA par casier)
  const catalog: [string, string, string, string, number, keyof typeof pk | null, number, number, number][] = [
    ["PRI65", "Primus 65 cl", "Bière", "BRASCO", 12, "c12", 8400, 9600, 9800],
    ["NGO65", "Ngok' 65 cl", "Bière", "BRASCO", 12, "c12", 8400, 9600, 9800],
    ["CAS65", "Castel 65 cl", "Bière", "BRASCO", 12, "c12", 9000, 10200, 10500],
    ["33EX65", "33 Export 65 cl", "Bière", "BRASCO", 12, "c12", 9000, 10200, 10500],
    ["MUT65", "Mützig 65 cl", "Bière", "BRASCO", 12, "c12", 9600, 10800, 11000],
    ["BEA33", "Beaufort 33 cl", "Bière", "BRASCO", 24, "c24", 11500, 13200, 13500],
    ["TUR65", "Turbo King 65 cl", "Bière", "BRALICO", 12, "c12", 9600, 10800, 11000],
    ["GUI33", "Guinness 33 cl", "Bière", "BRALICO", 24, "c24", 14500, 16300, 16500],
    ["DOP50", "Doppel 50 cl", "Bière", "BRALICO", 12, "c12", 9000, 10100, 10300],
    ["FUT30", "Bière pression fût 30 L", "Bière", "BRASCO", 1, "fut", 27000, 31000, 32000],
    ["COC30", "Coca-Cola 30 cl", "Boisson gazeuse", "BRASCO", 20, "c20", 6800, 7800, 8000],
    ["FAN30", "Fanta orange 30 cl", "Boisson gazeuse", "BRASCO", 20, "c20", 6800, 7800, 8000],
    ["SPR30", "Sprite 30 cl", "Boisson gazeuse", "BRASCO", 20, "c20", 6800, 7800, 8000],
    ["TOP30", "Top Ananas 30 cl", "Boisson gazeuse", "BRALICO", 20, "c20", 6200, 7200, 7400],
    ["MAY30", "Malta 30 cl", "Boisson gazeuse", "BRALICO", 20, "c20", 7400, 8400, 8600],
    ["EAU150", "Eau minérale 1,5 L (pack 6)", "Eau", "BRASCO", 6, null, 2400, 3000, 3200],
    ["EAU50", "Eau minérale 50 cl (pack 12)", "Eau", "BRALICO", 12, null, 2600, 3200, 3400],
    ["JUS1L", "Jus de mangue 1 L (pack 6)", "Jus", "BRALICO", 6, null, 5400, 6300, 6500],
    ["ENR25", "Énergisante 25 cl (pack 24)", "Énergisante", "BRALICO", 24, null, 14000, 16000, 16500],
    ["VIN75", "Vin rouge 75 cl (carton 6)", "Vin", "BRASCO", 6, null, 15000, 18000, 18500],
  ];
  const articles: { id: string; price: number; cost: number; pack: string | null; weight: number }[] = [];
  for (const [code, name, cat, sup, units, pack, cost, price, reg] of catalog) {
    const a = await prisma.article.create({
      data: {
        tenantId: T, code, name, categoryId: cats[cat], supplierId: sup === "BRASCO" ? brasco.id : bralico.id, unitsPerCase: units,
        format: `${units} unités`, packagingId: pack ? pk[pack].id : null, purchasePrice: cost, wholesalePrice: price, retailPrice: Math.min(Math.round(price * 1.08), reg), // RG-ART-02 : jamais au-dessus du prix homologué
        minPrice: Math.round(cost * 1.03), regulatedPrice: reg, alertThreshold: code === "FUT30" ? 5 : 40, fridgeSellable: cat !== "Vin",
      },
    });
    articles.push({ id: a.id, price, cost, pack: pack ? pk[pack].id : null, weight: cat === "Bière" ? 4 : cat === "Boisson gazeuse" ? 2 : 1 });
  }
  const weighted = articles.flatMap((a) => Array(a.weight).fill(a) as typeof articles);

  // 30 clients + client comptant
  const walkIn = await prisma.customer.create({ data: { tenantId: T, code: "CLI-00000", name: "CLIENT COMPTANT", customerTypeId: types.particulier, phone: "-", isWalkIn: true } });
  const quarters = ["Poto-Poto", "Bacongo", "Moungali", "Ouenzé", "Talangaï", "Makélékélé", "Mfilou", "Djiri"];
  const barNames = ["Bar La Détente", "Le Bon Coin", "Chez Maman Ida", "Le Palmier", "Bar Le Fleuve", "La Concorde", "Le Rond-Point", "Bar Mbongui", "Chez Tonton Jo", "Le Baobab",
    "Bar Ebina", "La Terrasse", "Le Kiosque", "Bar Mfoa", "Le Carrefour", "Chez Ya Brigitte", "Bar La Joie", "Le Petit Marché", "Maquis Lisanga", "Bar Mokili",
    "Alimentation Bénédiction", "Grossiste Ets Massamba", "Grossiste Ngoyi & Fils", "Restaurant Le Saka-Saka", "Restaurant Mami Wata", "Hôtel Olympic (bar)", "Revendeur Kimpa", "Revendeur Moukoko", "Snack Le Pélican", "Cave Saint-Pierre"];
  const customers: { id: string; type: string }[] = [];
  for (let i = 0; i < barNames.length; i++) {
    const name = barNames[i];
    const type = name.startsWith("Grossiste") ? "grossiste" : name.startsWith("Restaurant") || name.startsWith("Hôtel") ? "restaurant" : name.startsWith("Revendeur") || name.startsWith("Alimentation") ? "revendeur" : "bar";
    const c = await prisma.customer.create({
      data: {
        tenantId: T, code: `CLI-${String(i + 1).padStart(5, "0")}`, name, customerTypeId: types[type], phone: `+242 06 ${int(100, 999)} ${int(10, 99)} ${int(10, 99)}`,
        district: pick(quarters), city: "Brazzaville", salesRepId: users.commercial, creditLimit: type === "grossiste" ? 2_500_000 : int(2, 8) * 100_000,
        paymentDays: type === "grossiste" ? 14 : 7,
      },
    });
    customers.push({ id: c.id, type });
  }

  // stock initial
  const stockQty = new Map<string, number>();
  for (const a of articles) stockQty.set(a.id, 0);

  const today = workDate();
  const seqs: Record<string, number> = {};
  const next = (type: string, depot: string) => {
    const k = `${type}-${depot}`;
    seqs[k] = (seqs[k] ?? 0) + 1;
    return `${type}-${depot}-${today.getUTCFullYear()}-${String(seqs[k]).padStart(6, "0")}`;
  };
  const balances = new Map<string, number>(); // customerId|packagingId

  // 3 mois d'activité au dépôt principal
  for (let k = 90; k >= 0; k--) {
    const date = addDays(today, -k);
    const dow = date.getUTCDay();

    // achats : 2 par semaine
    if (dow === 1 || dow === 4) {
      for (const sup of [brasco, bralico]) {
        const lines = articles.filter((_, i) => (sup.code === "BRASCO" ? catalog[i][3] === "BRASCO" : catalog[i][3] === "BRALICO"));
        const chosen = lines.filter(() => rnd() < 0.75);
        const data = chosen.map((a) => {
          const q = int(30, 110) * (a.weight > 2 ? 2 : 1);
          stockQty.set(a.id, (stockQty.get(a.id) ?? 0) + q);
          return { articleId: a.id, qtyOrdered: q, qtyReceived: q, unitPrice: a.cost, amount: q * a.cost };
        });
        const total = data.reduce((s, l) => s + l.amount, 0);
        await prisma.purchase.create({
          data: {
            tenantId: T, depotId: d1.id, number: next("ACH", "D01"), date, supplierId: sup.id, status: "VALIDATED", totalGoods: total, totalDue: total, paid: k > 10 ? total : 0,
            createdById: users.magasinier, validatedById: users.gerant, validatedAt: date, lines: { create: data },
          },
        });
      }
    }

    // ventes : 8 à 22 par jour, plus le samedi
    const nSales = int(8, 18) + (dow === 6 ? 8 : 0) + (dow === 5 ? 4 : 0);
    for (let j = 0; j < nSales; j++) {
      const walk = rnd() < 0.25;
      const cust = walk ? { id: walkIn.id, type: "particulier" } : pick(customers);
      const nLines = walk ? 1 : int(1, 4);
      const used = new Set<string>();
      const lines: Prisma.SaleLineCreateWithoutSaleInput[] = [];
      let ht = 0, vat = 0, ttc = 0;
      const packOut = new Map<string, number>();
      for (let l = 0; l < nLines; l++) {
        const a = pick(weighted);
        if (used.has(a.id)) continue;
        used.add(a.id);
        let q = walk ? int(1, 3) : cust.type === "grossiste" ? int(20, 60) : int(2, 15);
        q = Math.min(q, Math.max(0, (stockQty.get(a.id) ?? 0)));
        if (q <= 0) continue;
        stockQty.set(a.id, (stockQty.get(a.id) ?? 0) - q);
        const lineTTC = q * a.price;
        const lineHT = Math.round(lineTTC / 1.189);
        lines.push({ articleId: a.id, quantity: q, unitPrice: a.price, amountHT: lineHT, amountVAT: lineTTC - lineHT, amountTax: 0, amountTTC: lineTTC, unitCost: a.cost });
        ht += lineHT; vat += lineTTC - lineHT; ttc += lineTTC;
        if (a.pack) packOut.set(a.pack, (packOut.get(a.pack) ?? 0) + q);
      }
      if (!lines.length) continue;
      const draft = k === 0 && rnd() < 0.1;
      const r = rnd();
      const paid = walk || r < 0.62 || k > 45 ? ttc : r < 0.82 ? Math.round(ttc * 0.5 / 100) * 100 : 0;
      const created = new Date(date.getTime() + (7 + int(0, 11)) * 3600_000 + int(0, 59) * 60000);
      const sale = await prisma.sale.create({
        data: {
          tenantId: T, depotId: d1.id, number: draft ? null : next("VTE", "D01"), date, customerId: cust.id, status: draft ? "DRAFT" : "VALIDATED",
          paymentStatus: paid >= ttc ? "PAID" : paid > 0 ? "PARTIAL" : "UNPAID", totalHT: ht, totalVAT: vat, totalTTC: ttc, totalDue: ttc, paid: draft ? 0 : paid,
          createdById: walk ? users.caissier : pick([users.caissier, users.commercial]), createdAt: created, validatedById: draft ? null : users.caissier, validatedAt: draft ? null : created,
          lines: { create: lines },
        },
      });
      if (!draft && paid > 0) {
        await prisma.payment.create({
          data: {
            tenantId: T, depotId: d1.id, number: next("PAI", "D01"), date, customerId: cust.id, amount: paid,
            mode: walk ? "cash" : pick(["cash", "cash", "cash", "mobile_money", "mobile_money", "cheque", "transfer"]),
            createdById: users.caissier, createdAt: created, allocations: { create: { saleId: sale.id, amount: paid } },
          },
        });
      }
      if (!draft && !walk) {
        for (const [p, q] of packOut) {
          const returned = Math.round(q * (0.75 + rnd() * 0.25));
          const key = `${cust.id}|${p}`;
          balances.set(key, (balances.get(key) ?? 0) + q - returned);
        }
      }
    }
  }

  for (const [a, q] of stockQty) {
    await prisma.stock.create({ data: { tenantId: T, depotId: d1.id, articleId: a, quantity: Math.max(0, q), fridgeQty: int(0, 6) } });
    await prisma.stock.create({ data: { tenantId: T, depotId: d2.id, articleId: a, quantity: int(10, 120) } });
  }
  for (const [key, q] of balances) {
    if (q <= 0) continue;
    const [customerId, packagingId] = key.split("|");
    await prisma.customerPackagingBalance.create({ data: { tenantId: T, customerId, packagingId, quantity: Math.min(q, int(2, 40)), lastMoveAt: addDays(today, -int(0, 40)) } });
  }
  for (const p of Object.values(pk)) {
    await prisma.packagingStock.create({ data: { tenantId: T, depotId: d1.id, packagingId: p.id, empties: int(40, 400), owedToSupplier: int(20, 200) } });
  }

  // caisse ouverte ce matin
  await prisma.cashSession.create({ data: { tenantId: T, depotId: d1.id, userId: users.caissier, openedAt: new Date(today.getTime() + 7 * 3600_000), openingFloat: 50000 } });

  // 3 règles de ristourne : par casier, par paliers, sur objectif
  const start = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  await prisma.rebateRule.createMany({
    data: [
      { tenantId: T, name: "Brasco : ristourne par casier", direction: "received", method: "per_unit", basis: "quantity", value: 372, period: "monthly", startDate: start, filters: { supplierIds: [brasco.id] } },
      { tenantId: T, name: "Bars : paliers mensuels", direction: "granted", method: "tiers", basis: "quantity", tierMode: "progressive", period: "monthly", startDate: start,
        tiers: [{ from: 0, value: 100 }, { from: 200, value: 150 }, { from: 500, value: 200 }], filters: { customerTypeIds: [types.bar] } },
      { tenantId: T, name: "Bralico : prime trimestrielle", direction: "received", method: "target", basis: "quantity", value: 250000, target: 3000, period: "quarterly", startDate: start, filters: { supplierIds: [bralico.id] } },
    ],
  });

  // super-administrateur plateforme
  await prisma.platformAdmin.upsert({ where: { login: "nexus" }, update: {}, create: { login: "nexus", name: "NEXUS TECHNOLOGIES CORP", passwordHash: hash } });

  const counts = await Promise.all([prisma.sale.count({ where: { tenantId: T } }), prisma.payment.count({ where: { tenantId: T } }), prisma.purchase.count({ where: { tenantId: T } })]);
  console.log(`DEMO prête : ${counts[0]} ventes, ${counts[1]} paiements, ${counts[2]} achats. Connexion : code DEMO, identifiant gerant, mot de passe ${DEMO_PASSWORD}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
