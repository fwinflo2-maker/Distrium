// Moteur de ristournes (cahier des charges § 8) : calcul pur, sans accès à la base.

export type Method = "per_unit" | "percent" | "tiers" | "target";
export type Basis = "quantity" | "amount";
export type Period = "operation" | "monthly" | "quarterly" | "yearly";
export interface Tier { from: number; value: number }

export interface RuleCalc {
  method: Method;
  basis: Basis;
  value: number;
  tiers?: Tier[] | null;
  tierMode?: "whole" | "progressive" | null;
  target?: number | null;
}
export interface Volume { quantity: number; amountHT: number }
export interface CalcLine { label: string; base: number; value: number; amount: number }
export interface RebateResult { volume: number; amount: number; lines: CalcLine[]; progress: number | null }

export const METHODS: Record<Method, string> = { per_unit: "Montant par casier", percent: "% du chiffre d'affaires HT", tiers: "Paliers de volume", target: "Prime sur objectif" };
export const PERIODS: Record<Period, string> = { operation: "Par opération", monthly: "Mensuelle", quarterly: "Trimestrielle", yearly: "Annuelle" };
export const STATUSES: Record<string, string> = { calculated: "Calculé", validated: "Validé", partially_settled: "Réglé partiellement", settled: "Réglé", cancelled: "Annulé" };

const round = (v: number, d: number) => Math.round(v * 10 ** d + Math.sign(v) * 1e-7) / 10 ** d;

/**
 * Montant d'une ristourne pour un volume cumulé (§ 8.3).
 * Paliers : la valeur est un montant par casier, ou un pourcentage quand la base est le CA.
 */
export function computeRebate(rule: RuleCalc, v: Volume, decimals = 0): RebateResult {
  const volume = rule.method === "percent" ? v.amountHT : rule.method === "per_unit" ? v.quantity : rule.basis === "amount" ? v.amountHT : v.quantity;
  const lines: CalcLine[] = [];
  const percent = rule.basis === "amount";
  const apply = (base: number, value: number) => round(percent ? (base * value) / 100 : base * value, decimals);
  let progress: number | null = null;

  if (rule.method === "per_unit") {
    lines.push({ label: "Casiers × montant", base: volume, value: rule.value, amount: round(volume * rule.value, decimals) });
  } else if (rule.method === "percent") {
    lines.push({ label: "CA HT × taux", base: volume, value: rule.value, amount: round((volume * rule.value) / 100, decimals) });
  } else if (rule.method === "tiers") {
    const tiers = [...(rule.tiers ?? [])].sort((a, b) => a.from - b.from);
    if (rule.tierMode === "progressive") {
      tiers.forEach((t, i) => {
        const next = tiers[i + 1]?.from ?? Infinity;
        const base = Math.max(0, Math.min(volume, next) - t.from);
        if (base > 0) lines.push({ label: next === Infinity ? `Au-delà de ${t.from}` : `De ${t.from} à ${next}`, base, value: t.value, amount: apply(base, t.value) });
      });
    } else {
      const t = [...tiers].reverse().find((x) => volume >= x.from);
      if (t && volume > 0) lines.push({ label: `Palier atteint (à partir de ${t.from})`, base: volume, value: t.value, amount: apply(volume, t.value) });
    }
  } else {
    const target = rule.target ?? 0;
    progress = target > 0 ? round((volume / target) * 100, 1) : 0;
    const reached = target > 0 && volume >= target;
    lines.push({ label: reached ? "Objectif atteint" : "Objectif non atteint", base: volume, value: rule.value, amount: reached ? round(rule.value, decimals) : 0 });
  }
  return { volume, amount: round(lines.reduce((s, l) => s + l.amount, 0), decimals), lines, progress };
}

/** Périodicité « par opération » : la règle s'applique à chaque document puis les montants s'additionnent. */
export function computePerOperation(rule: RuleCalc, operations: Volume[], decimals = 0): RebateResult {
  const results = operations.map((o) => computeRebate(rule, o, decimals));
  const volume = results.reduce((s, r) => s + r.volume, 0);
  const amount = round(results.reduce((s, r) => s + r.amount, 0), decimals);
  return { volume, amount, lines: [{ label: `${operations.length} opération(s)`, base: volume, value: rule.value, amount }], progress: null };
}

export interface Filters { supplierIds?: string[]; categoryIds?: string[]; articleIds?: string[]; customerTypeIds?: string[]; customerIds?: string[] }
export interface RebateLine { documentId: string; articleId: string; supplierId: string; categoryId: string; customerId?: string | null; customerTypeId?: string | null; quantity: number; amountHT: number }

/** Une liste de filtres vide ne restreint rien ; les listes renseignées se cumulent. */
export function matches(l: RebateLine, f: Filters | null | undefined): boolean {
  const ok = (list: string[] | undefined, v: string | null | undefined) => !list?.length || (!!v && list.includes(v));
  return ok(f?.supplierIds, l.supplierId) && ok(f?.categoryIds, l.categoryId) && ok(f?.articleIds, l.articleId)
    && ok(f?.customerTypeIds, l.customerTypeId) && ok(f?.customerIds, l.customerId);
}

/**
 * RG-RIS-03 : les règles s'additionnent, sauf qu'une ligne couverte par une règle exclusive
 * n'est comptée que pour elle (la première exclusive dans l'ordre fourni).
 */
export function assignLines<R extends { id: string; filters?: Filters | null; exclusive?: boolean }>(lines: RebateLine[], rules: R[]): Map<string, RebateLine[]> {
  const out = new Map<string, RebateLine[]>(rules.map((r) => [r.id, []]));
  for (const l of lines) {
    const hit = rules.filter((r) => matches(l, r.filters));
    const exclusive = hit.find((r) => r.exclusive);
    for (const r of exclusive ? [exclusive] : hit) out.get(r.id)!.push(l);
  }
  return out;
}

export function sumVolume(lines: RebateLine[]): Volume {
  return lines.reduce((s, l) => ({ quantity: s.quantity + l.quantity, amountHT: s.amountHT + l.amountHT }), { quantity: 0, amountHT: 0 });
}

/** Bornes [start, end] (dates incluses, UTC) de la période contenant `date`. */
export function periodBounds(period: Period, date: Date): { start: Date; end: Date } {
  const y = date.getUTCFullYear(), m = date.getUTCMonth();
  const [from, months] = period === "yearly" ? [0, 12] : period === "quarterly" ? [m - (m % 3), 3] : [m, 1];
  return { start: new Date(Date.UTC(y, from, 1)), end: new Date(Date.UTC(y, from + months, 0)) };
}

/** Projection en fin de période au rythme constaté (jours écoulés, aujourd'hui compris). */
export function projection(volume: number, start: Date, end: Date, today: Date): number {
  const day = 86400_000;
  const total = Math.round((end.getTime() - start.getTime()) / day) + 1;
  const elapsed = Math.min(total, Math.max(1, Math.floor((today.getTime() - start.getTime()) / day) + 1));
  return round((volume / elapsed) * total, 0);
}

/** Statut après un règlement (§ 8.6). */
export function settlementStatus(amount: number, settled: number): "validated" | "partially_settled" | "settled" {
  if (settled <= 0) return "validated";
  return settled + 0.005 >= amount ? "settled" : "partially_settled";
}
