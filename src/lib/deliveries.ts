// Tournées (cahier des charges § 7.10) : calculs purs, partagés entre le dépôt et le téléphone du livreur.

export const TOUR_STATUS: Record<string, string> = { planned: "Planifiée", loaded: "Chargée", in_progress: "En cours", done: "Terminée", closed: "Clôturée" };
export const STOP_STATUS: Record<string, string> = { pending: "À livrer", delivered: "Livré", partial: "Partiel", refused: "Refusé", absent: "Client absent", conflict: "À revoir au dépôt" };
export const REASONS = ["Refus du client", "Manque d'argent", "Client absent", "Produit manquant", "Autre"];

export interface Qty { articleId: string; qty: number }

/** Quantités à charger : somme des lignes de toutes les commandes, par article. */
export function loadTotals(stops: { lines: Qty[] }[]): Qty[] {
  const m = new Map<string, number>();
  for (const s of stops) for (const l of s.lines) m.set(l.articleId, (m.get(l.articleId) ?? 0) + l.qty);
  return [...m].map(([articleId, qty]) => ({ articleId, qty }));
}

/** RG-LIV-01 : avertissement quand le chargement dépasse la capacité du véhicule. */
export function capacityWarning(totalCases: number, capacity: number): string | null {
  return capacity > 0 && totalCases > capacity ? `Le chargement (${totalCases} casiers) dépasse la capacité du véhicule (${capacity}).` : null;
}

/** Empreinte d'une commande : si elle change au dépôt pendant la tournée, la version du dépôt prévaut (RG-MOB-04). */
export function orderVersion(status: string, lines: { articleId: string; quantity: number; unitPrice: number }[]): string {
  return `${status}|${lines.map((l) => `${l.articleId}:${l.quantity}:${l.unitPrice}`).sort().join(",")}`;
}

export function stopStatus(ordered: Qty[], delivered: Qty[]): "delivered" | "partial" | "refused" {
  const got = new Map(delivered.map((d) => [d.articleId, d.qty]));
  if (!delivered.some((d) => d.qty > 0)) return "refused";
  return ordered.every((o) => (got.get(o.articleId) ?? 0) >= o.qty) ? "delivered" : "partial";
}

/** Rapprochement du retour de tournée : espèces attendues, remises, écart. */
export function cashReconciliation(stops: { collected: number; payMode: string | null }[], handed: number) {
  const expected = stops.filter((s) => s.payMode === "cash").reduce((a, s) => a + s.collected, 0);
  return { expected, handed, gap: handed - expected };
}
