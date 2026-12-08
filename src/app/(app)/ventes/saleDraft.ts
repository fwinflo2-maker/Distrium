// Copie locale de la vente en cours de saisie : elle survit à une coupure ou à un rechargement (A21).
const PREFIX = "distrium.vente.";
const MAX_AGE = 12 * 3600_000;

export const draftKey = (mode: string, depotId: string) => `${PREFIX}${mode}.${depotId}`;

export function readDraft<T>(key: string): T | null {
  try {
    const d = JSON.parse(localStorage.getItem(key) ?? "null") as { at: number; value: T } | null;
    return d && Date.now() - d.at < MAX_AGE ? d.value : null;
  } catch {
    return null;
  }
}

export function writeDraft(key: string, value: unknown | null) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
  } catch { /* stockage plein ou interdit : la saisie continue sans copie */ }
}

/** Après un enregistrement réussi. */
export function clearSaleDrafts() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
  } catch { /* rien à effacer */ }
}
