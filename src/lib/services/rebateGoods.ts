// Règlement d'une ristourne accordée en marchandise (RG-RIS-05) : une vente à prix 0 liée au relevé.
import "server-only";
import type { Prisma } from "@prisma/client";
import { salePrice } from "@/lib/flows";
import { settlementStatus } from "@/lib/rebates";
import { RuleError, type Tx } from "./ledger";
import { saveDraft, validateSale } from "./sales";
import { workDate } from "./dashboard";
import type { StatementDetail } from "./rebates";

const n = (v: unknown) => (v == null ? 0 : Number(v));

export async function settleInGoods(tx: Tx, tid: string, userId: string, id: string, d: { depotId: string; articleId: string; qty: number }) {
  const s = await tx.rebateStatement.findFirst({ where: { id, tenantId: tid } });
  if (!s || s.direction !== "granted") throw new RuleError("Seule une ristourne accordée se règle en marchandise.");
  if (!["validated", "partially_settled"].includes(s.status)) throw new RuleError("Validez le relevé avant de le régler.");
  if (!(d.qty > 0)) throw new RuleError("Saisissez le nombre de casiers offerts.");
  const [article, customer] = await Promise.all([
    tx.article.findFirst({ where: { id: d.articleId, tenantId: tid, active: true }, include: { prices: true } }),
    tx.customer.findFirst({ where: { id: s.partyId, tenantId: tid } }),
  ]);
  if (!article) throw new RuleError("Choisissez l'article offert.");
  if (!customer) throw new RuleError("Client introuvable.");
  const type = await tx.customerType.findUnique({ where: { id: customer.customerTypeId } });
  // La marchandise est comptée au prix de vente du client.
  const price = salePrice({ wholesale: n(article.wholesalePrice), retail: article.retailPrice == null ? null : n(article.retailPrice), purchase: n(article.purchasePrice), typePrices: Object.fromEntries(article.prices.map((p) => [p.customerTypeId, n(p.price)])) }, type ?? undefined);
  const value = d.qty * price;
  const rest = n(s.amount) - n(s.settled);
  if (value > rest + 0.005) throw new RuleError(`${d.qty} × ${price} = ${value} : cela dépasse le reste à reverser (${rest}).`);

  const detail = s.detail as unknown as StatementDetail;
  const date = workDate();
  const saleId = await saveDraft(tx, tid, userId, null, {
    depotId: d.depotId, date, customerId: customer.id, kind: "NORMAL", delivery: false, isOrder: false, rebate: 0, note: `Ristourne en marchandise : ${detail.rule.name}`,
    lines: [{ articleId: article.id, quantity: d.qty, unitPrice: 0, discountPct: 0 }], packaging: [],
  });
  // Seule une éventuelle caution reste due : le gérant a déjà décidé de servir ce client.
  const sale = await validateSale(tx, tid, saleId, { userId, isManager: true, forceCredit: true, confirm: true });
  const settled = n(s.settled) + value;
  const next: StatementDetail = { ...detail, settlements: [...(detail.settlements ?? []), { date: date.toISOString().slice(0, 10), amount: value, mode: "goods", reference: sale.number, note: `${d.qty} × ${article.name}`, userId }] };
  await tx.rebateStatement.update({ where: { id }, data: { settled, status: settlementStatus(n(s.amount), settled), detail: next as unknown as Prisma.InputJsonValue } });
  return { saleId, number: sale.number, value };
}
