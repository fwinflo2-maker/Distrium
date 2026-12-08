// Tournées : planification, chargement, livraison, retour (§ 7.10, RG-MOB). Toujours dans une transaction.
import "server-only";
import type { Prisma } from "@prisma/client";
import { cashReconciliation, loadTotals, orderVersion, stopStatus, type Qty } from "@/lib/deliveries";
import { companyOf, moveStock, recordPayment, requireCash, nextNumber, RuleError, type Tx } from "./ledger";
import { saveReturn } from "./packaging";
import { saveDraft, validateSale } from "./sales";
import { workDate } from "./dashboard";

const n = (v: unknown) => (v == null ? 0 : Number(v));
type Empty = { packagingId: string; qty: number };

async function tourOf(tx: Tx, tid: string, id: string) {
  const t = await tx.tour.findFirst({ where: { id, tenantId: tid }, include: { stops: { orderBy: { position: "asc" } } } });
  if (!t) throw new RuleError("Tournée introuvable.");
  return t;
}
const salesOf = (tx: Tx, tid: string, ids: string[]) => tx.sale.findMany({ where: { tenantId: tid, id: { in: ids } }, include: { lines: true, packaging: true } });
const linesOf = (s: { lines: { articleId: string; quantity: unknown }[] }): Qty[] => s.lines.map((l) => ({ articleId: l.articleId, qty: n(l.quantity) }));

export const versionOf = (s: { status: string; lines: { articleId: string; quantity: unknown; unitPrice: unknown }[] }) =>
  orderVersion(s.status, s.lines.map((l) => ({ articleId: l.articleId, quantity: n(l.quantity), unitPrice: n(l.unitPrice) })));

export interface TourInput { depotId: string; date: Date; vehicleId: string; driverId: string; helper?: string | null; note?: string | null; saleIds: string[] }

export async function saveTour(tx: Tx, tid: string, userId: string, id: string | null, d: TourInput) {
  if (!d.saleIds.length) throw new RuleError("Ajoutez au moins une commande à la tournée.");
  const [vehicle, driver, sales] = await Promise.all([
    tx.vehicle.findFirst({ where: { id: d.vehicleId, tenantId: tid, active: true } }),
    tx.user.findFirst({ where: { id: d.driverId, tenantId: tid, active: true } }),
    salesOf(tx, tid, d.saleIds),
  ]);
  if (!vehicle) throw new RuleError("Choisissez un véhicule actif.");
  if (!driver) throw new RuleError("Choisissez le livreur.");
  if (sales.length !== d.saleIds.length || sales.some((s) => s.status !== "DRAFT" || s.depotId !== d.depotId || s.kind !== "NORMAL"))
    throw new RuleError("Une commande n'est plus disponible : actualisez la page.");
  const busy = await tx.tourStop.count({ where: { tenantId: tid, saleId: { in: d.saleIds }, status: "pending", tour: { status: { not: "closed" }, ...(id && { id: { not: id } }) } } });
  if (busy) throw new RuleError("Une commande est déjà dans une autre tournée.");
  const data = { depotId: d.depotId, date: d.date, vehicleId: d.vehicleId, driverId: d.driverId, helper: d.helper ?? null, note: d.note ?? null };
  const stops = d.saleIds.map((saleId, i) => ({ tenantId: tid, saleId, position: i + 1 }));
  let tourId = id;
  if (id) {
    const old = await tourOf(tx, tid, id);
    if (old.status !== "planned") throw new RuleError("Le camion est chargé : la tournée ne se modifie plus.");
    await tx.sale.updateMany({ where: { tenantId: tid, id: { in: old.stops.map((s) => s.saleId) }, status: "DRAFT" }, data: { orderStatus: "TO_PREPARE" } });
    await tx.tourStop.deleteMany({ where: { tourId: id } });
    await tx.tour.update({ where: { id }, data: { ...data, stops: { create: stops } } });
  } else {
    // Numéro continu par entreprise et par année.
    const year = d.date.getUTCFullYear();
    const count = await tx.tour.count({ where: { tenantId: tid, number: { startsWith: `TRN-${year}-` } } });
    tourId = (await tx.tour.create({ data: { ...data, tenantId: tid, number: `TRN-${year}-${String(count + 1).padStart(5, "0")}`, createdById: userId, stops: { create: stops } } })).id;
  }
  await tx.sale.updateMany({ where: { tenantId: tid, id: { in: d.saleIds } }, data: { orderStatus: "ASSIGNED", delivery: true, isOrder: true } });
  return tourId!;
}

export async function deleteTour(tx: Tx, tid: string, id: string) {
  const t = await tourOf(tx, tid, id);
  if (t.status !== "planned") throw new RuleError("Seule une tournée planifiée peut être supprimée.");
  await tx.sale.updateMany({ where: { tenantId: tid, id: { in: t.stops.map((s) => s.saleId) }, status: "DRAFT" }, data: { orderStatus: "TO_PREPARE" } });
  await tx.tour.delete({ where: { id } });
}

/** Chargement : le stock quitte le dépôt pour le « stock camion ». */
export async function loadTour(tx: Tx, tid: string, userId: string, id: string) {
  const t = await tourOf(tx, tid, id);
  if (t.status !== "planned") throw new RuleError("Cette tournée est déjà chargée.");
  const vehicle = await tx.vehicle.findFirstOrThrow({ where: { id: t.vehicleId, tenantId: tid } });
  const sales = await salesOf(tx, tid, t.stops.map((s) => s.saleId));
  for (const l of loadTotals(sales.map((s) => ({ lines: linesOf(s) })))) {
    const base = { tid, articleId: l.articleId, type: "tour_load", sourceType: "Tour", sourceId: t.id, userId };
    await moveStock(tx, { ...base, depotId: t.depotId, qty: -l.qty });
    await moveStock(tx, { ...base, depotId: vehicle.stockDepotId, qty: l.qty });
  }
  await tx.tour.update({ where: { id }, data: { status: "loaded" } });
}

export async function startTour(tx: Tx, tid: string, id: string) {
  const t = await tourOf(tx, tid, id);
  if (t.status !== "loaded") throw new RuleError("Chargez le camion avant de partir.");
  await tx.tour.update({ where: { id }, data: { status: "in_progress" } });
}

export interface DeliveryInput {
  stopId: string; clientRef: string; version: string; delivered: Qty[]; empties: Empty[]; absent?: boolean; reason?: string | null;
  collected: number; payMode: string | null; payRef?: string | null; signature?: string | null; at?: Date;
}

/**
 * Confirmation d'un arrêt (RG-MOB-02) : la vente est validée au dépôt avec les quantités livrées.
 * Idempotente (clientRef) pour que le téléphone puisse renvoyer sans risque.
 */
export async function deliverStop(tx: Tx, tid: string, userId: string, d: DeliveryInput): Promise<{ status: string; conflict?: string }> {
  const stop = await tx.tourStop.findFirst({ where: { id: d.stopId, tenantId: tid }, include: { tour: true } });
  if (!stop) throw new RuleError("Arrêt introuvable.");
  if (stop.clientRef === d.clientRef) return { status: stop.status };
  if (stop.status !== "pending") throw new RuleError("Cet arrêt a déjà été traité.");
  if (!["loaded", "in_progress"].includes(stop.tour.status)) throw new RuleError("La tournée n'est pas en cours.");
  if (d.collected > 0 && !d.payMode) throw new RuleError("Choisissez le mode de paiement.");
  const [sale] = await salesOf(tx, tid, [stop.saleId]);
  if (!sale) throw new RuleError("Commande introuvable.");

  const at = d.at ?? new Date();
  if (versionOf(sale) !== d.version) {
    const conflict = "La commande a été modifiée au dépôt pendant la tournée : la version du dépôt est conservée.";
    await tx.tourStop.update({ where: { id: stop.id }, data: { status: "conflict", reason: conflict, clientRef: d.clientRef, delivered: d.delivered as unknown as Prisma.InputJsonValue, empties: d.empties as unknown as Prisma.InputJsonValue, collected: d.collected, payMode: d.payMode, payRef: d.payRef, deliveredAt: at } });
    await finishIfDone(tx, stop.tourId);
    return { status: "conflict", conflict };
  }

  const ordered = linesOf(sale);
  const delivered = ordered.map((o) => ({ articleId: o.articleId, qty: d.absent ? 0 : Math.max(0, d.delivered.find((x) => x.articleId === o.articleId)?.qty ?? 0) }));
  if (delivered.some((x) => x.qty > (ordered.find((o) => o.articleId === x.articleId)?.qty ?? 0))) throw new RuleError("On ne livre pas plus que la commande.");
  const status = d.absent ? "absent" : stopStatus(ordered, delivered);
  if (status !== "delivered" && !d.reason) throw new RuleError("Indiquez le motif de l'écart.");
  const empties = d.empties.filter((e) => e.qty > 0);

  if (status === "delivered" || status === "partial") {
    const vehicle = await tx.vehicle.findFirstOrThrow({ where: { id: stop.tour.vehicleId, tenantId: tid } });
    // Les casiers livrés repassent par le dépôt, d'où la validation de la vente les sort.
    for (const l of delivered.filter((x) => x.qty > 0)) {
      const base = { tid, articleId: l.articleId, type: "tour_deliver", sourceType: "TourStop", sourceId: stop.id, userId };
      await moveStock(tx, { ...base, depotId: vehicle.stockDepotId, qty: -l.qty });
      await moveStock(tx, { ...base, depotId: stop.tour.depotId, qty: l.qty });
    }
    const packIds = new Set([...sale.packaging.map((p) => p.packagingId), ...empties.map((e) => e.packagingId)]);
    const arts = await tx.article.findMany({ where: { tenantId: tid, id: { in: delivered.map((x) => x.articleId) } }, include: { packaging: true } });
    for (const a of arts) if (a.packaging?.returnable) packIds.add(a.packaging.id);
    await saveDraft(tx, tid, userId, sale.id, {
      depotId: sale.depotId, date: stop.tour.date, customerId: sale.customerId, kind: sale.kind, delivery: true, isOrder: true, note: sale.note, rebate: n(sale.rebateDeducted),
      lines: sale.lines.map((l) => ({ articleId: l.articleId, quantity: delivered.find((x) => x.articleId === l.articleId)?.qty ?? 0, unitPrice: n(l.unitPrice), discountPct: n(l.discountPct) })),
      packaging: [...packIds].map((packagingId) => ({ packagingId, returned: empties.find((e) => e.packagingId === packagingId)?.qty ?? 0 })),
    });
    // La commande a été acceptée au dépôt avant chargement : la livraison constatée ne se refuse plus.
    await validateSale(tx, tid, sale.id, { userId, isManager: true, forceCredit: true, confirm: true });
    await tx.sale.update({ where: { id: sale.id }, data: { orderStatus: status === "partial" ? "PARTIAL" : "DELIVERED" } });
  } else {
    await tx.sale.update({ where: { id: sale.id }, data: { orderStatus: "REFUSED" } });
  }

  await tx.tourStop.update({
    where: { id: stop.id },
    data: { status, reason: d.reason ?? null, clientRef: d.clientRef, delivered: delivered as unknown as Prisma.InputJsonValue, empties: empties as unknown as Prisma.InputJsonValue, collected: d.collected, payMode: d.collected > 0 ? d.payMode : null, payRef: d.payRef ?? null, signature: d.signature ?? null, deliveredAt: at },
  });
  await finishIfDone(tx, stop.tourId);
  return { status };
}

async function finishIfDone(tx: Tx, tourId: string) {
  const left = await tx.tourStop.count({ where: { tourId, status: "pending" } });
  await tx.tour.update({ where: { id: tourId }, data: { status: left ? "in_progress" : "done" } });
}

/**
 * Retour de tournée : invendus réintégrés, vides des arrêts non livrés enregistrés,
 * encaissements passés en caisse avec rapprochement attendu / remis / écart.
 */
export async function closeTour(tx: Tx, tid: string, userId: string, id: string, handed: number, gapNote: string | null) {
  const t = await tourOf(tx, tid, id);
  if (t.status !== "done") throw new RuleError("Tous les arrêts doivent être traités avant de clôturer.");
  const vehicle = await tx.vehicle.findFirstOrThrow({ where: { id: t.vehicleId, tenantId: tid } });
  const company = await companyOf(tx, tid);
  const cash = cashReconciliation(t.stops.map((s) => ({ collected: n(s.collected), payMode: s.payMode })), handed);
  if (Math.abs(cash.gap) > 0.005 && !gapNote) throw new RuleError("Expliquez l'écart entre le montant attendu et le montant remis.");

  const moves = await tx.stockMovement.findMany({ where: { tenantId: tid, depotId: vehicle.stockDepotId, sourceId: { in: [t.id, ...t.stops.map((s) => s.id)] } } });
  const rest = new Map<string, number>();
  for (const m of moves) rest.set(m.articleId, (rest.get(m.articleId) ?? 0) + n(m.quantity));
  for (const [articleId, qty] of rest) {
    if (qty <= 0) continue;
    const base = { tid, articleId, type: "tour_return", sourceType: "Tour", sourceId: t.id, userId };
    await moveStock(tx, { ...base, depotId: vehicle.stockDepotId, qty: -qty });
    await moveStock(tx, { ...base, depotId: t.depotId, qty });
  }

  const sales = await salesOf(tx, tid, t.stops.map((s) => s.saleId));
  const date = workDate();
  for (const stop of t.stops) {
    const sale = sales.find((s) => s.id === stop.saleId);
    if (!sale) continue;
    const delivered = stop.status === "delivered" || stop.status === "partial";
    const empties = (stop.empties ?? []) as unknown as Empty[];
    if (!delivered && stop.status !== "conflict" && empties.length)
      await saveReturn(tx, tid, userId, { depotId: t.depotId, customerId: sale.customerId, refundMode: "credit", lines: empties.map((e) => ({ packagingId: e.packagingId, goodQty: e.qty, brokenQty: 0 })) });
    // Argent reçu : affecté à la vente livrée, le surplus (ou le paiement d'une ancienne dette) suit la règle ordinaire.
    if (n(stop.collected) > 0 && stop.payMode)
      await recordPayment(tx, { tid, depotId: t.depotId, customerId: sale.customerId, amount: n(stop.collected), mode: stop.payMode, reference: stop.payRef ?? t.number, date, userId, decimals: company.currencyDecimals, ...(delivered && n(stop.collected) <= n(sale.totalDue) - n(sale.paid) && { saleIds: [sale.id] }) });
  }
  if (Math.abs(cash.gap) > 0.005) {
    const session = await requireCash(tx, tid, t.depotId, userId);
    await tx.cashEntry.create({ data: {
      tenantId: tid, depotId: t.depotId, cashSessionId: session.id, date, kind: cash.gap < 0 ? "out" : "in", category: "Écart de tournée", amount: Math.abs(cash.gap), mode: "cash", status: "validated",
      label: `${t.number} : ${gapNote}`, number: await nextNumber(tx, tid, "DEP", t.depotId, date), sourceType: "Tour", sourceId: t.id, createdById: userId, validatedById: userId, validatedAt: new Date(),
    } });
  }
  // Les commandes non livrées redeviennent disponibles pour une autre tournée.
  await tx.sale.updateMany({ where: { tenantId: tid, id: { in: t.stops.map((s) => s.saleId) }, status: "DRAFT" }, data: { orderStatus: "TO_PREPARE" } });
  await tx.tour.update({ where: { id }, data: { status: "closed", cashHanded: handed, gapNote, closedAt: new Date() } });
  return cash;
}
