// Arrondis et formats monétaires (RG-VTE-04, RG-GEN-01).

export function decimalsFor(currency: string): number {
  return currency === "USD" || currency === "EUR" ? 2 : 0;
}

export function round(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * f) / f;
}

const SYMBOL: Record<string, string> = { XAF: "F", CDF: "FC", USD: "$", EUR: "€" };

/** 1250000 → « 1 250 000 F » (espace insécable fine comme séparateur de milliers). */
export function formatMoney(value: number | string | { toString(): string }, currency = "XAF"): string {
  const n = typeof value === "number" ? value : Number(value.toString());
  const d = decimalsFor(currency);
  const s = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  return `${s.replace(/\u202f|\u00a0/g, "\u202f")}\u00a0${SYMBOL[currency] ?? currency}`;
}

export function formatQty(value: number | string | { toString(): string }, maxDecimals = 2): string {
  const n = typeof value === "number" ? value : Number(value.toString());
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: maxDecimals }).format(n);
}

/** JJ/MM/AAAA (RG-GEN-02). */
export function formatDate(d: Date | string): string {
  const x = typeof d === "string" ? new Date(d) : d;
  return x.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Montant en lettres (reçu de paiement, § 10.2). */
export function inWords(n: number): string {
  const u = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
  const t = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
  const below100 = (x: number): string => {
    if (x < 17) return u[x];
    if (x < 20) return "dix-" + u[x - 10];
    const d = Math.floor(x / 10), r = x % 10;
    if (d === 7 || d === 9) return t[d] + (d === 7 && r === 1 ? " et " : "-") + below100(10 + r);
    if (r === 0) return d === 8 ? "quatre-vingts" : t[d];
    return t[d] + (r === 1 && d !== 8 ? " et un" : "-" + u[r]);
  };
  const below1000 = (x: number): string => {
    const c = Math.floor(x / 100), r = x % 100;
    const head = c === 0 ? "" : c === 1 ? "cent" : u[c] + " cent" + (r === 0 ? "s" : "");
    return [head, r ? below100(r) : ""].filter(Boolean).join(" ");
  };
  n = Math.floor(Math.abs(n));
  if (n === 0) return "zéro";
  const parts: string[] = [];
  const mds = Math.floor(n / 1e9), mns = Math.floor((n % 1e9) / 1e6), ths = Math.floor((n % 1e6) / 1000), rest = n % 1000;
  if (mds) parts.push(below1000(mds) + (mds > 1 ? " milliards" : " milliard"));
  if (mns) parts.push(below1000(mns) + (mns > 1 ? " millions" : " million"));
  if (ths) parts.push(ths === 1 ? "mille" : below1000(ths).replace(/cents$/, "cent") + " mille");
  if (rest) parts.push(below1000(rest));
  return parts.join(" ");
}
