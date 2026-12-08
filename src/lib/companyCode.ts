// Code entreprise tiré des initiales du nom (3 à 12 lettres ou chiffres).

/** Mots qui ne comptent pas dans les initiales : articles, liaisons et formes juridiques. */
const IGNORED = new Set(["DE", "DU", "DES", "D", "LA", "LE", "LES", "L", "ET", "EN", "AU", "SA", "SARL", "SARLU", "SAS", "SASU", "SUARL"]);

export function companyCodeFromName(name: string): string {
  const all = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  const kept = all.filter((w) => !IGNORED.has(w));
  const words = kept.length ? kept : all;
  if (!words.length) return "";
  let code = words.map((w) => w[0]).join("").slice(0, 6);
  // Moins de 3 initiales : on complète avec la suite du dernier mot.
  if (code.length < 3) code = (code + words[words.length - 1].slice(1)).slice(0, 3);
  return code.padEnd(3, "X");
}

/** Premier code libre : ABF, puis ABF2, ABF3… */
export async function freeCompanyCode(base: string, taken: (code: string) => Promise<boolean>): Promise<string> {
  const root = base || "ENT";
  let code = root;
  for (let n = 2; await taken(code); n++) code = root.slice(0, 12 - String(n).length) + n;
  return code;
}
