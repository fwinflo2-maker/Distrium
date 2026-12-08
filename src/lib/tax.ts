// Calcul d'une ligne : HT / TVA / taxes / TTC (RG-VTE-01 à 04).
import { round } from "./money";

export interface LineTaxInput {
  quantity: number;
  unitPrice: number; // TTC si pricesIncludeVat, sinon HT
  discountPct?: number;
  vatRate: number; // 19.25 pour 19,25 %
  pricesIncludeVat: boolean;
  vatExempt?: boolean; // RG-VTE-02 : grossiste et vatOnWholesale = false
  taxes?: { kind: "PER_UNIT" | "PERCENT"; value: number }[];
  decimals: number;
}

export interface LineTaxResult { ht: number; vat: number; tax: number; ttc: number }

export function computeLine(i: LineTaxInput): LineTaxResult {
  const gross = i.quantity * i.unitPrice * (1 - (i.discountPct ?? 0) / 100);
  const rate = i.vatExempt ? 0 : i.vatRate / 100;
  let ht: number, vat: number;
  if (i.pricesIncludeVat) {
    const ttcGoods = round(gross, i.decimals);
    ht = round(ttcGoods / (1 + rate), i.decimals);
    vat = round(ttcGoods - ht, i.decimals);
  } else {
    ht = round(gross, i.decimals);
    vat = round(ht * rate, i.decimals);
  }
  const tax = round(
    (i.taxes ?? []).reduce((s, t) => s + (t.kind === "PER_UNIT" ? t.value * i.quantity : (ht * t.value) / 100), 0),
    i.decimals,
  );
  return { ht, vat, tax, ttc: round(ht + vat + tax, i.decimals) };
}

export function sumLines(lines: LineTaxResult[]): LineTaxResult {
  return lines.reduce((a, l) => ({ ht: a.ht + l.ht, vat: a.vat + l.vat, tax: a.tax + l.tax, ttc: a.ttc + l.ttc }), { ht: 0, vat: 0, tax: 0, ttc: 0 });
}
