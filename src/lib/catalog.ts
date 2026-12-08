// Règles du catalogue (cahier des charges § 7.2.3) : fonctions pures, testées.

export type PriceMode = "FREE" | "CONTROLLED" | "REGULATED";

export interface ArticlePrices {
  purchasePrice: number;
  wholesalePrice: number;
  retailPrice: number | null;
  minPrice: number | null;
  regulatedPrice: number | null;
  typePrices: { label: string; price: number }[];
}

export interface PriceCheck { errors: Record<string, string>; warnings: string[] }

const fmt = (v: number) => new Intl.NumberFormat("fr-FR").format(v);

export function checkArticlePrices(p: ArticlePrices, mode: PriceMode): PriceCheck {
  const errors: Record<string, string> = {};
  const warnings: string[] = [];

  // RG-ART-01
  if (p.minPrice != null && p.wholesalePrice < p.minPrice)
    errors.wholesalePrice = `Le prix de gros doit être au moins égal au prix minimum (${fmt(p.minPrice)}).`;
  if (p.wholesalePrice < p.purchasePrice)
    warnings.push(`Le prix de gros (${fmt(p.wholesalePrice)}) est inférieur au prix d'achat (${fmt(p.purchasePrice)}).`);

  // RG-ART-02
  if (mode === "REGULATED") {
    if (p.regulatedPrice == null) errors.regulatedPrice = "Le prix homologué est obligatoire : votre pays est en mode prix homologués.";
    else {
      const cap = p.regulatedPrice;
      if (p.wholesalePrice > cap) errors.wholesalePrice = `Le prix de gros dépasse le prix homologué (${fmt(cap)}).`;
      if (p.retailPrice != null && p.retailPrice > cap) errors.retailPrice = `Le prix de détail dépasse le prix homologué (${fmt(cap)}).`;
      const over = p.typePrices.filter((t) => t.price > cap);
      if (over.length) errors.typePrices = `Prix au-dessus du prix homologué (${fmt(cap)}) : ${over.map((t) => t.label).join(", ")}.`;
    }
  }
  return { errors, warnings };
}

/**
 * Prix appliqué à une vente (§ 7.2.3) : prix spécifique du type de client → prix de gros
 * (bar, grossiste, revendeur) → prix de détail (particulier), à défaut le prix de gros.
 */
export function resolvePrice(a: { wholesalePrice: number; retailPrice: number | null }, type: { usesWholesalePrice: boolean }, specific?: number | null): number {
  if (specific != null) return specific;
  if (type.usesWholesalePrice) return a.wholesalePrice;
  return a.retailPrice ?? a.wholesalePrice;
}

/** Champs de prix suivis dans l'historique (RG-ART-03). */
export const PRICE_FIELDS = { purchasePrice: "Prix d'achat", wholesalePrice: "Prix de gros", retailPrice: "Prix de détail", minPrice: "Prix minimum", regulatedPrice: "Prix homologué" } as const;

export function priceChanges(before: Record<string, number | null>, after: Record<string, number | null>) {
  return Object.keys(PRICE_FIELDS)
    .filter((k) => (before[k] ?? null) !== (after[k] ?? null))
    .map((field) => ({ field, oldValue: before[field] ?? null, newValue: after[field] ?? null }));
}

/** Numéro de téléphone au format du pays : « 06 600 00 00 » → « +242 06 600 00 00 ». */
export function normalizePhone(raw: string, prefix: string): { value: string } | { error: string } {
  const t = raw.trim();
  if (t === "-" ) return { value: "-" };
  const digits = t.replace(/[^\d+]/g, "");
  const p = prefix.replace("+", "");
  let national = digits.startsWith("+") ? null : digits;
  if (digits.startsWith("+")) {
    if (!digits.startsWith("+" + p)) return { error: `Le numéro doit commencer par ${prefix} ou être saisi sans indicatif.` };
    national = digits.slice(1 + p.length);
  } else if (digits.startsWith("00" + p)) national = digits.slice(2 + p.length);
  if (!national || national.length < 7 || national.length > 10) return { error: "Numéro de téléphone incomplet : saisissez 7 à 10 chiffres." };
  // 9 chiffres : 06 600 00 00 ; 8 ou 10 chiffres : par paires ; 7 chiffres : 600 00 00
  const head = national.length === 9 ? [national.slice(0, 2), national.slice(2, 5)] : national.length === 7 ? [national.slice(0, 3)] : [];
  const rest = national.slice(head.join("").length).match(/.{1,2}/g) ?? [];
  const groups = [...head, ...rest];
  return { value: `${prefix} ${groups.join(" ")}` };
}

/** Code client suivant : CLI-00042 → CLI-00043. */
export function nextCustomerCode(last: string | null): string {
  const n = last ? Number(last.replace(/\D/g, "")) || 0 : 0;
  return `CLI-${String(n + 1).padStart(5, "0")}`;
}
