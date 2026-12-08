// Moteur des flux (Lot 2) : fonctions pures, partagées entre l'écran de saisie et le serveur, testées.
import { computeLine, type LineTaxResult } from "./tax";
import { round } from "./money";

export type DepositMode = "CASH" | "EXCHANGE" | "LOAN";
export type PriceMode = "FREE" | "CONTROLLED" | "REGULATED";

// ───────────────────────── Ventes : calcul (RG-VTE-01 à 06) ─────────────────────────

export interface SaleLineInput {
  articleId: string;
  quantity: number;
  unitPrice: number;
  discountPct?: number;
  taxes?: { kind: "PER_UNIT" | "PERCENT"; value: number }[];
  packaging?: { id: string; depositPrice: number } | null;
}

export interface SalePackagingInput { packagingId: string; out?: number; returned?: number; depositPrice?: number }

export interface SaleCalcInput {
  lines: SaleLineInput[];
  packaging?: SalePackagingInput[]; // ajustements saisis (sortis modifiés, vides repris)
  vatRate: number;
  pricesIncludeVat: boolean;
  vatExempt: boolean; // RG-VTE-02
  decimals: number;
  depositMode: DepositMode;
  depositInInvoice: boolean;
  depositExempt: boolean;
  noDeposit?: boolean; // cession sortante : ni TVA ni caution
  rebateAvailable?: number; // avoir disponible
  rebateRequested?: number; // avoir que le caissier choisit de déduire
}

export interface SalePackagingRow { packagingId: string; out: number; returned: number; net: number; depositUnit: number; amount: number }

export interface SaleCalc {
  lines: (LineTaxResult & { articleId: string })[];
  packaging: SalePackagingRow[];
  ht: number; vat: number; tax: number; ttc: number;
  deposit: number; // caution ajoutée au net à payer (RG-VTE-05)
  depositValue: number; // valeur de la caution des emballages nets, même si non facturée
  rebate: number;
  net: number;
}

export function computeSale(i: SaleCalcInput): SaleCalc {
  const lines = i.lines.filter((l) => l.quantity > 0).map((l) => ({
    articleId: l.articleId,
    ...computeLine({ quantity: l.quantity, unitPrice: l.unitPrice, discountPct: l.discountPct, vatRate: i.vatRate, pricesIncludeVat: i.pricesIncludeVat, vatExempt: i.vatExempt || !!i.noDeposit, taxes: i.noDeposit ? [] : l.taxes, decimals: i.decimals }),
  }));
  // Emballages : « sortis » = quantité des articles consignés, modifiable ; « repris » saisi.
  const auto = new Map<string, { out: number; price: number }>();
  for (const l of i.lines) {
    if (!l.packaging || l.quantity <= 0) continue;
    const a = auto.get(l.packaging.id) ?? { out: 0, price: l.packaging.depositPrice };
    a.out += l.quantity;
    auto.set(l.packaging.id, a);
  }
  const manual = new Map((i.packaging ?? []).map((p) => [p.packagingId, p]));
  const ids = [...new Set([...auto.keys(), ...manual.keys()])];
  const charge = i.depositMode === "CASH" && !i.depositExempt && !i.noDeposit;
  const packaging = ids.map((id) => {
    const a = auto.get(id), m = manual.get(id);
    const out = m?.out ?? a?.out ?? 0;
    const returned = m?.returned ?? 0;
    const depositUnit = a?.price ?? m?.depositPrice ?? 0;
    const net = out - returned;
    return { packagingId: id, out, returned, net, depositUnit: charge ? depositUnit : 0, amount: charge ? round(net * depositUnit, i.decimals) : 0 };
  }).filter((p) => p.out > 0 || p.returned > 0);

  const sum = lines.reduce((a, l) => ({ ht: a.ht + l.ht, vat: a.vat + l.vat, tax: a.tax + l.tax, ttc: a.ttc + l.ttc }), { ht: 0, vat: 0, tax: 0, ttc: 0 });
  const depositValue = packaging.reduce((s, p) => s + p.amount, 0);
  const deposit = i.depositInInvoice ? depositValue : 0;
  const before = round(sum.ttc + deposit, i.decimals);
  // RG-VTE-06 : avoir déduit dans la limite du net à payer et de l'avoir disponible
  const rebate = Math.max(0, Math.min(i.rebateRequested ?? 0, i.rebateAvailable ?? 0, before));
  return { lines, packaging, ...sum, deposit, depositValue, rebate, net: round(before - rebate, i.decimals) };
}

/** Droit de toucher au prix d'une vente (A16) : « non », « à la baisse » ou libre. Renvoie le refus, ou null. */
export function priceRefusal(rule: "yes" | "down" | "no", price: number, def: number, name: string): string | null {
  if (rule === "down" && price > def) return `${name} : votre profil ne permet pas d'augmenter le prix (${def} au maximum).`;
  if (rule === "no" && price !== def) return `${name} : votre profil ne permet pas de modifier le prix (${def}).`;
  return null;
}

/** Prix prérempli selon le type de client (§ 7.2.3) ; cession : prix d'achat. */
export function salePrice(a: { wholesale: number; retail: number | null; typePrices: Record<string, number>; purchase: number }, type: { id: string; usesWholesalePrice: boolean } | undefined, transfer = false): number {
  if (transfer) return a.purchase;
  const specific = type ? a.typePrices[type.id] : undefined;
  if (specific != null) return specific;
  if (type?.usesWholesalePrice ?? true) return a.wholesale;
  return a.retail ?? a.wholesale;
}

export type PayStatus = "UNPAID" | "PARTIAL" | "PAID";
export function paymentStatus(due: number, paid: number): PayStatus {
  if (paid <= 0 && due > 0) return "UNPAID";
  return paid + 0.005 >= due ? "PAID" : "PARTIAL";
}

// ───────────────────────── Ventes : contrôles à la validation (RG-VTE-10 à 16) ─────────────────────────

export interface SaleCheckInput {
  lines: { name: string; quantity: number; unitPrice: number; available: number; minPrice: number | null; regulatedPrice: number | null }[];
  priceMode: PriceMode;
  isManager: boolean;
  customer: { status: "ACTIVE" | "BLOCKED" | "PENDING"; isWalkIn: boolean; creditLimit: number; outstanding: number };
  remaining: number; // reste dû après le paiement immédiat
  creditControl: "block" | "warn";
  forceCredit: boolean;
  cashPayment: boolean;
  cashOpen: boolean;
  packaging: { name: string; returned: number; out: number; balance: number }[];
  fmt: (n: number) => string;
}

export interface CheckResult { errors: string[]; warnings: string[]; creditForced: boolean }

const q = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(n);

export function checkSale(i: SaleCheckInput): CheckResult {
  const errors: string[] = [], warnings: string[] = [];
  let creditForced = false;
  if (!i.lines.length) errors.push("Ajoutez au moins un article.");
  for (const l of i.lines) {
    if (l.quantity > l.available + 1e-9) errors.push(`Stock insuffisant pour ${l.name} : ${q(Math.max(0, l.available))} disponibles, ${q(l.quantity)} demandés.`);
    if (i.priceMode === "REGULATED" && l.regulatedPrice != null && l.unitPrice > l.regulatedPrice)
      errors.push(`${l.name} : le prix ${i.fmt(l.unitPrice)} dépasse le prix homologué (${i.fmt(l.regulatedPrice)}).`);
    if (l.minPrice != null && l.unitPrice < l.minPrice) {
      const m = `${l.name} : le prix ${i.fmt(l.unitPrice)} est sous le prix minimum (${i.fmt(l.minPrice)}).`;
      if (i.isManager) warnings.push(m); else errors.push(m + " Seul le gérant peut vendre sous ce prix.");
    }
  }
  const c = i.customer;
  if (c.status === "PENDING") errors.push("Ce client attend la validation du gérant : la vente ne peut pas encore être validée.");
  if (i.remaining > 0.005) {
    if (c.isWalkIn) errors.push("Le client comptant doit tout payer maintenant : saisissez le paiement complet ou choisissez un client.");
    else if (c.status === "BLOCKED") errors.push("Client bloqué : la vente à crédit est impossible. Encaissez la totalité ou débloquez le client.");
    else if (c.outstanding + i.remaining > c.creditLimit + 0.005) {
      const m = `Plafond de crédit dépassé : encours ${i.fmt(c.outstanding)} + reste dû ${i.fmt(i.remaining)} > plafond ${i.fmt(c.creditLimit)}.`;
      if (i.creditControl === "warn" || (i.isManager && i.forceCredit)) { warnings.push(m); creditForced = i.isManager && i.forceCredit; }
      else errors.push(m + (i.isManager ? " Cochez « Forcer le crédit » pour passer outre (l'action sera tracée)." : " Seul le gérant peut forcer."));
    }
  }
  if (i.cashPayment && !i.cashOpen) errors.push("La caisse est fermée : ouvrez-la avant d'encaisser des espèces.");
  for (const p of i.packaging)
    if (p.returned > p.out + p.balance + 1e-9) errors.push(`${p.name} : ${q(p.returned)} vides repris, mais le client n'en doit que ${q(Math.max(0, p.out + p.balance))}.`);
  return { errors, warnings, creditForced };
}

// ───────────────────────── Encaissements (RG-PAI-01 à 03) ─────────────────────────

export interface OpenSale { id: string; due: number; date: string | Date }

/** Affecte un montant aux ventes impayées, de la plus ancienne à la plus récente ; le surplus devient un avoir. */
export function allocate(amount: number, sales: OpenSale[], decimals = 0, chosen?: string[]): { allocations: { saleId: string; amount: number }[]; surplus: number } {
  let left = round(amount, decimals);
  const ordered = [...sales]
    .filter((s) => s.due > 0 && (!chosen || chosen.includes(s.id)))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const allocations: { saleId: string; amount: number }[] = [];
  for (const s of ordered) {
    if (left <= 0) break;
    const a = round(Math.min(left, s.due), decimals);
    allocations.push({ saleId: s.id, amount: a });
    left = round(left - a, decimals);
  }
  return { allocations, surplus: Math.max(0, left) };
}

// ───────────────────────── Caisse (§ 7.8) ─────────────────────────

export const DENOMINATIONS = [10000, 5000, 2000, 1000, 500, 100, 50, 25, 10, 5, 1];

export function countTotal(count: Record<string, number>): number {
  return Object.entries(count).reduce((s, [k, v]) => s + (k === "coins" || k === "mobile" ? Number(v) || 0 : Number(k) * (Number(v) || 0)), 0);
}

/** Solde théorique espèces = fond + encaissements espèces + entrées − dépenses − versements − remboursements. */
export function cashExpected(opening: number, moves: { amount: number; direction: "in" | "out" }[]): number {
  return moves.reduce((s, m) => s + (m.direction === "in" ? m.amount : -m.amount), opening);
}

// ───────────────────────── Achats, stock, emballages ─────────────────────────

/** Coût moyen pondéré après une entrée (RG-ACH-01, option « prix moyen pondéré »). */
export function weightedCost(stockQty: number, stockCost: number, inQty: number, inCost: number, decimals = 0): number {
  const base = Math.max(0, stockQty);
  if (base + inQty <= 0) return inCost;
  return round((base * stockCost + inQty * inCost) / (base + inQty), decimals);
}

export interface PurchaseCalcInput { lines: { qtyReceived: number; unitPrice: number }[]; loadingFeePerCase: number; loadingFees?: number | null; packaging: { receivedFull: number; returnedEmpty: number; depositUnit: number }[]; decimals: number }
export function computePurchase(i: PurchaseCalcInput) {
  const goods = round(i.lines.reduce((s, l) => s + round(l.qtyReceived * l.unitPrice, i.decimals), 0), i.decimals);
  const cases = i.lines.reduce((s, l) => s + l.qtyReceived, 0);
  const loading = i.loadingFees != null ? i.loadingFees : round(cases * i.loadingFeePerCase, i.decimals);
  const deposit = round(i.packaging.reduce((s, p) => s + (p.receivedFull - p.returnedEmpty) * p.depositUnit, 0), i.decimals);
  return { goods, cases, loading, deposit, total: round(goods + loading + deposit, i.decimals) };
}

/** Retour de vides : remboursement des seuls emballages en bon état (RG-EMB-02, 03). */
export function returnRefund(lines: { goodQty: number; brokenQty: number; depositPrice: number }[], brokenRetentionPct: number, decimals = 0) {
  const good = lines.reduce((s, l) => s + l.goodQty * l.depositPrice, 0);
  const broken = lines.reduce((s, l) => s + l.brokenQty * l.depositPrice * (1 - brokenRetentionPct / 100), 0);
  return round(good + broken, decimals);
}

export function inventoryGap(theoretical: number, counted: number, unitCost: number, decimals = 0) {
  const qty = counted - theoretical;
  return { qty, value: round(qty * unitCost, decimals) };
}

/** VTE-D01-2026-000123 (RG-DOC-06). */
export function docNumber(prefix: string, depotCode: string, year: number, n: number): string {
  return `${prefix}-${depotCode}-${year}-${String(n).padStart(6, "0")}`;
}

export const PAYMENT_MODES: Record<string, string> = {
  cash: "Espèces", mobile_money: "Mobile Money", cheque: "Chèque", transfer: "Virement", rebate: "Avoir de ristourne", deposit: "Caution", credit: "Avoir client",
};
export const LOSS_REASONS: Record<string, string> = { breakage: "Casse", expiry: "Péremption", theft: "Vol", tasting: "Dégustation", other: "Autre" };
export const BREAKAGE_CAUSES: Record<string, string> = { handling: "Manutention", customer: "Client", transport: "Transport" };
export const EXPENSE_CATEGORIES = ["Carburant", "Salaire", "Loyer", "Électricité", "Chargement", "Réparation", "Divers"];
export const INCOME_CATEGORIES = ["Apport", "Remboursement", "Divers"];
