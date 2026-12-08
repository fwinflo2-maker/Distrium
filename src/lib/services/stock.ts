// Stock (§ 7.7) : inventaires, pertes, transferts frigo.
import "server-only";
import { companyOf, movePackaging, moveStock, nextNumber, reversePackaging, reverseStock, RuleError, type Tx } from "./ledger";
import { workDate } from "./dashboard";

const n = (v: unknown) => (v == null ? 0 : Number(v));

/** Ouvre un inventaire : photographie du théorique (principal + frigo) au moment de la création. */
export async function createInventory(tx: Tx, tid: string, userId: string, d: { depotId: string; target: "articles" | "packaging"; categoryId?: string | null; note?: string | null }) {
  const open = await tx.inventory.findFirst({ where: { tenantId: tid, depotId: d.depotId, status: "DRAFT", target: d.target } });
  if (open) throw new RuleError("Un inventaire est déjà en cours dans ce dépôt : terminez-le ou annulez-le d'abord.");
  const date = workDate();
  let lines: { articleId?: string; packagingId?: string; theoretical: number; unitCost: number }[];
  if (d.target === "packaging") {
    const [packs, stocks] = await Promise.all([tx.packaging.findMany({ where: { tenantId: tid, returnable: true, active: true } }), tx.packagingStock.findMany({ where: { tenantId: tid, depotId: d.depotId } })]);
    lines = packs.map((p) => ({ packagingId: p.id, theoretical: n(stocks.find((s) => s.packagingId === p.id)?.empties), unitCost: n(p.depositPrice) }));
  } else {
    const arts = await tx.article.findMany({ where: { tenantId: tid, active: true, ...(d.categoryId && { categoryId: d.categoryId }) }, include: { stocks: { where: { depotId: d.depotId } } } });
    lines = arts.map((a) => ({ articleId: a.id, theoretical: n(a.stocks[0]?.quantity) + n(a.stocks[0]?.fridgeQty), unitCost: n(a.purchasePrice) }));
  }
  if (!lines.length) throw new RuleError("Rien à inventorier pour ce choix.");
  return tx.inventory.create({ data: { tenantId: tid, depotId: d.depotId, date, target: d.target, scope: d.categoryId ? "category" : "all", categoryId: d.categoryId ?? null, note: d.note ?? null, createdById: userId, lines: { create: lines } } });
}

export async function saveCounts(tx: Tx, tid: string, id: string, counts: Record<string, number | null>) {
  const inv = await tx.inventory.findFirst({ where: { id, tenantId: tid } });
  if (!inv || inv.status !== "DRAFT") throw new RuleError("Cet inventaire n'est plus modifiable.");
  for (const [lineId, v] of Object.entries(counts)) await tx.inventoryLine.updateMany({ where: { id: lineId, inventoryId: id }, data: { counted: v } });
}

/** Validation par le gérant : chaque écart devient un mouvement d'ajustement (RG-STK-03). */
export async function validateInventory(tx: Tx, tid: string, id: string, userId: string) {
  const inv = await tx.inventory.findFirst({ where: { id, tenantId: tid }, include: { lines: true } });
  if (!inv || inv.status !== "DRAFT") throw new RuleError("Cet inventaire n'est pas en cours.");
  const missing = inv.lines.filter((l) => l.counted == null).length;
  if (missing === inv.lines.length) throw new RuleError("Aucune quantité comptée : saisissez le comptage avant de valider.");
  for (const l of inv.lines) {
    if (l.counted == null) continue;
    const gap = n(l.counted) - n(l.theoretical);
    if (Math.abs(gap) < 1e-9) continue;
    if (l.articleId) await moveStock(tx, { tid, depotId: inv.depotId, articleId: l.articleId, qty: gap, type: "inventory", sourceType: "Inventory", sourceId: inv.id, userId, allowNegative: true });
    else if (l.packagingId) await movePackaging(tx, { tid, depotId: inv.depotId, packagingId: l.packagingId, type: "inventory", emptiesDelta: gap, sourceType: "Inventory", sourceId: inv.id, userId });
  }
  const number = await nextNumber(tx, tid, "INV", inv.depotId, inv.date);
  await tx.inventory.update({ where: { id }, data: { number, status: "VALIDATED", validatedById: userId, validatedAt: new Date() } });
  return { number, missing };
}

export async function cancelInventory(tx: Tx, tid: string, id: string, userId: string, reason: string) {
  const inv = await tx.inventory.findFirst({ where: { id, tenantId: tid } });
  if (!inv || inv.status === "CANCELLED") throw new RuleError("Inventaire introuvable ou déjà annulé.");
  if (inv.status === "VALIDATED") {
    await reverseStock(tx, tid, "Inventory", id, "Annulation impossible");
    await reversePackaging(tx, tid, "Inventory", id);
  }
  await tx.inventory.update({ where: { id }, data: { status: "CANCELLED", cancelledById: userId, cancelledAt: new Date(), cancelReason: reason } });
}

/** Perte (casse, péremption, vol…) : brouillon saisi par le magasinier, validée par le gérant (RG-STK-04). */
export async function createLoss(tx: Tx, tid: string, userId: string, d: { depotId: string; articleId: string; quantity: number; reason: string; note?: string | null }) {
  if (!(d.quantity > 0)) throw new RuleError("Saisissez une quantité supérieure à zéro.");
  const a = await tx.article.findFirst({ where: { id: d.articleId, tenantId: tid } });
  if (!a) throw new RuleError("Article introuvable.");
  return tx.loss.create({ data: { tenantId: tid, depotId: d.depotId, date: workDate(), articleId: a.id, quantity: d.quantity, reason: d.reason, note: d.note ?? null, unitCost: a.purchasePrice, createdById: userId } });
}

export async function validateLoss(tx: Tx, tid: string, id: string, userId: string) {
  const l = await tx.loss.findFirst({ where: { id, tenantId: tid } });
  if (!l || l.status !== "DRAFT") throw new RuleError("Cette perte n'est pas en attente de validation.");
  await moveStock(tx, { tid, depotId: l.depotId, articleId: l.articleId, qty: -n(l.quantity), type: "loss", sourceType: "Loss", sourceId: l.id, userId });
  const number = await nextNumber(tx, tid, "PER", l.depotId, l.date);
  await tx.loss.update({ where: { id }, data: { number, status: "VALIDATED", validatedById: userId, validatedAt: new Date() } });
  return number;
}

export async function cancelLoss(tx: Tx, tid: string, id: string, userId: string, reason: string) {
  const l = await tx.loss.findFirst({ where: { id, tenantId: tid } });
  if (!l || l.status === "CANCELLED") throw new RuleError("Perte introuvable ou déjà annulée.");
  if (l.status === "VALIDATED") await reverseStock(tx, tid, "Loss", id, "Annulation impossible");
  await tx.loss.update({ where: { id }, data: { status: "CANCELLED", cancelledById: userId, cancelledAt: new Date(), cancelReason: reason } });
}

/** Transfert entre stock principal et frigo (§ 7.7.5). qty > 0 : vers le frigo. */
export async function fridgeTransfer(tx: Tx, tid: string, userId: string, d: { depotId: string; articleId: string; qty: number }) {
  const { cfg } = await companyOf(tx, tid);
  if (!cfg.stock.fridgeEnabled) throw new RuleError("Le stock frigo est désactivé dans les paramètres.");
  if (!d.qty) throw new RuleError("Saisissez une quantité.");
  const a = await tx.article.findFirst({ where: { id: d.articleId, tenantId: tid } });
  if (!a?.fridgeSellable) throw new RuleError("Cet article ne se vend pas au frigo.");
  const sourceId = `FRG-${Date.now().toString(36)}`;
  await moveStock(tx, { tid, depotId: d.depotId, articleId: a.id, qty: -d.qty, location: "main", type: "fridge", sourceType: "FridgeTransfer", sourceId, userId, name: a.name });
  await moveStock(tx, { tid, depotId: d.depotId, articleId: a.id, qty: d.qty, location: "fridge", type: "fridge", sourceType: "FridgeTransfer", sourceId, userId, name: a.name });
}
