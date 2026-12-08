// Outils des actions serveur : lecture du formulaire, erreurs par champ, messages lisibles.
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { Forbidden } from "./auth";

export interface FormState {
  ok?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  warnings?: string[];
  values?: Record<string, string>;
}

export function formValues(fd: FormData): Record<string, string> {
  const v: Record<string, string> = {};
  for (const [k, val] of fd.entries()) if (typeof val === "string" && !k.startsWith("$ACTION")) v[k] = val;
  return v;
}

/** « 1 250 000,50 » → 1250000.5 ; vide → null. */
export function parseNumber(v: unknown): number | null {
  if (v == null) return null;
  const s = String(v).replace(/[\s  ]/g, "").replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const num = (msg: string) => z.preprocess(parseNumber, z.number({ error: msg }).refine((n) => !Number.isNaN(n), msg));
export const zf = {
  text: (msg: string) => z.string({ error: msg }).trim().min(1, msg),
  opt: () => z.string().trim().optional().transform((s) => (s ? s : null)),
  money: (msg = "Saisissez un montant.") => num(msg).pipe(z.number().min(0, "Le montant doit être positif ou nul.")),
  optMoney: () => z.preprocess(parseNumber, z.number().refine((n) => !Number.isNaN(n), "Montant invalide.").pipe(z.number().min(0, "Le montant doit être positif ou nul.")).nullable()),
  int: (msg: string, min = 0) => num(msg).pipe(z.number().int("Nombre entier attendu.").min(min, min > 0 ? `Au moins ${min}.` : "Valeur positive attendue.")),
  pct: (msg: string) => num(msg).pipe(z.number().min(0, "Pourcentage positif attendu.").max(100, "100 % au maximum.")),
  check: () => z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
};

export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) {
    const k = i.path.join(".");
    if (!out[k]) out[k] = i.message;
  }
  return out;
}

/** Lit et valide un formulaire ; renvoie soit les données, soit l'état d'erreur prêt à afficher. */
export function parseForm<S extends z.ZodTypeAny>(schema: S, fd: FormData): { data: z.infer<S> } | { state: FormState } {
  const values = formValues(fd);
  const r = schema.safeParse(values);
  if (r.success) return { data: r.data };
  return { state: { error: "Certains champs sont à corriger.", fieldErrors: fieldErrors(r.error), values } };
}

/** Traduit les erreurs connues (droits, doublons) en message pour l'utilisateur. */
export function errorState(e: unknown, values?: Record<string, string>, uniqueField = "code"): FormState {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
  if (e instanceof Forbidden) return { error: e.message, values };
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
    return { error: "Ce code est déjà utilisé.", fieldErrors: { [uniqueField]: "Déjà utilisé : choisissez un autre code." }, values };
  if (e instanceof Error && !(e instanceof Prisma.PrismaClientKnownRequestError)) return { error: e.message, values };
  console.error(e);
  return { error: "L'enregistrement n'a pas abouti. Réessayez ; si le problème continue, contactez le support.", values };
}
