// Abonnement par entreprise (§ 14). Après l'échéance : un délai de grâce avec avertissement, puis le compte
// est verrouillé jusqu'au paiement. Les données ne sont jamais supprimées.
export interface SubscriptionState { status: string; subscriptionEndsAt: Date | null; isTrial?: boolean }
export interface Policy { warnDays: number; graceHours: number }
export const DEFAULT_POLICY: Policy = { warnDays: 15, graceHours: 24 };

export type Phase = "active" | "warning" | "grace" | "locked";
export interface Access { phase: Phase; daysLeft: number | null; lockAt: Date | null }

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const UTC_OFFSET = HOUR; // Afrique centrale (UTC+1) : le dernier jour se termine à minuit sur place.

/** Instant où le dernier jour payé se termine. */
export const expiresAt = (end: Date) => new Date(end.getTime() + DAY - UTC_OFFSET);

/** Nombre de jours restants, dernier jour compris (0 ou moins : échéance passée). */
export function daysLeft(end: Date | null, now = new Date()): number | null {
  return end ? Math.ceil((expiresAt(end).getTime() - now.getTime()) / DAY) : null;
}

/** Calculé à chaque requête à partir des dates : aucun programme à lancer pour verrouiller. */
export function accessOf(t: SubscriptionState, policy: Policy = DEFAULT_POLICY, now = new Date()): Access {
  const left = daysLeft(t.subscriptionEndsAt, now);
  const lockAt = t.subscriptionEndsAt ? new Date(expiresAt(t.subscriptionEndsAt).getTime() + policy.graceHours * HOUR) : null;
  const at = (phase: Phase): Access => ({ phase, daysLeft: left, lockAt });
  if (t.status === "SUSPENDED") return at("locked");
  if (!lockAt || left === null) return at("active");
  if (now >= lockAt) return at("locked");
  if (left <= 0) return at("grace");
  // Un essai est court : on ne presse le client que les cinq derniers jours.
  const warnDays = t.isTrial ? Math.min(policy.warnDays, 5) : policy.warnDays;
  return at(left <= warnDays ? "warning" : "active");
}

/** Lecture seule : réservée à une décision de l'éditeur. */
export const isReadOnly = (t: SubscriptionState) => t.status === "READ_ONLY";

/** Jour (minuit UTC) à partir d'un instant, à l'heure d'Afrique centrale. */
export function dayOf(now = new Date()): Date {
  return new Date(new Date(now.getTime() + UTC_OFFSET).toISOString().slice(0, 10) + "T00:00:00Z");
}

/** Nouvelle échéance après un paiement : à la suite de la période en cours, sinon à partir d'aujourd'hui. */
export function extendEnd(end: Date | null, months: number, now = new Date()): Date {
  const yesterday = new Date(dayOf(now).getTime() - DAY);
  const from = end && end > yesterday ? end : yesterday;
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
  const lastOfMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(from.getUTCDate(), lastOfMonth));
  return d;
}

/** Échéance qui laisse `days` jours d'accès, aujourd'hui compris (essai ou délai accordé). */
export const endAfterDays = (days: number, now = new Date()) => new Date(dayOf(now).getTime() + (days - 1) * DAY);
