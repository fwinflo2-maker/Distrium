"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { actionCtx, audit, type Ctx } from "@/lib/auth";
import { errorState, type FormState } from "@/lib/forms";
import { readSettings } from "@/lib/settings";
import { priceRefusal, salePrice } from "@/lib/flows";
import { assertDateOpen, RuleError } from "@/lib/services/ledger";
import { NeedsConfirm, saveDraft, unvalidateSale, validateSale, type SaleDraftInput } from "@/lib/services/sales";
import { reverseStock } from "@/lib/services/ledger";

const num = z.coerce.number().finite();
const payloadSchema = z.object({
  id: z.string().nullish(),
  depotId: z.string().min(1, "Choisissez le dépôt."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  customerId: z.string().min(1, "Choisissez le client."),
  kind: z.enum(["NORMAL", "FRIDGE", "TRANSFER_OUT"]),
  delivery: z.boolean(),
  targetDepotId: z.string().nullish(),
  note: z.string().max(500).nullish(),
  lines: z.array(z.object({ articleId: z.string(), quantity: num.min(0), unitPrice: num.min(0), discountPct: num.min(0).max(100) })),
  packaging: z.array(z.object({ packagingId: z.string(), out: num.min(0).optional(), returned: num.min(0).optional() })),
  rebate: num.min(0),
  payment: z.object({ mode: z.string(), amount: num.min(0), reference: z.string().nullish() }).nullish(),
  forceCredit: z.boolean(),
});

const LABEL = { draft: "Brouillon enregistré.", order: "Commande enregistrée : elle apparaît dans les commandes à préparer.", validate: "Vente validée." };

/** Applique les droits sur les prix et remises (§ 4 : prix modifié, remise manuelle). Le serveur ne fait jamais confiance à l'écran. */
async function enforcePrices(ctx: Ctx, d: SaleDraftInput) {
  const [company, customer, arts] = await Promise.all([
    ctx.db.company.findFirst(), ctx.db.customer.findFirst({ where: { id: d.customerId } }),
    ctx.db.article.findMany({ where: { id: { in: d.lines.map((l) => l.articleId) } }, include: { prices: true } }),
  ]);
  if (!customer) throw new RuleError("Client introuvable.");
  if (ctx.has("customers.own") && !customer.isWalkIn && customer.salesRepId !== ctx.s.uid) throw new RuleError("Ce client n'est pas dans votre portefeuille.");
  const type = await ctx.db.customerType.findFirst({ where: { id: customer.customerTypeId } });
  const cfg = readSettings(company?.settings);
  const restricted = ctx.s.role === "CASHIER" || ctx.s.role === "SALES";
  const rule = !ctx.has("sales.price") ? "no" : restricted ? cfg.sales.cashierPriceEdit : "yes";
  const maxDisc = !ctx.has("sales.discount") ? 0 : restricted ? cfg.sales.cashierMaxDiscountPct : 100;
  for (const l of d.lines) {
    const a = arts.find((x) => x.id === l.articleId);
    if (!a) throw new RuleError("Un article de la vente n'existe plus.");
    if (!a.active && d.kind !== "TRANSFER_OUT") throw new RuleError(`${a.name} est inactif : il ne peut plus être vendu.`);
    const def = salePrice({ wholesale: Number(a.wholesalePrice), retail: a.retailPrice == null ? null : Number(a.retailPrice), purchase: Number(a.purchasePrice), typePrices: Object.fromEntries(a.prices.map((p) => [p.customerTypeId, Number(p.price)])) }, type ? { id: type.id, usesWholesalePrice: type.usesWholesalePrice } : undefined, d.kind === "TRANSFER_OUT");
    if (d.kind === "TRANSFER_OUT") l.unitPrice = def;
    else {
      const refusal = priceRefusal(rule, l.unitPrice, def, a.name);
      if (refusal) throw new RuleError(refusal);
    }
    if (l.discountPct > maxDisc) throw new RuleError(`Remise de ${l.discountPct} % sur ${a.name} : votre profil est limité à ${maxDisc} %.`);
    if (d.kind === "FRIDGE" && !a.fridgeSellable) throw new RuleError(`${a.name} n'est pas vendable au frigo.`);
  }
  return cfg;
}

export async function saveSale(_: FormState, fd: FormData): Promise<FormState> {
  const intent = String(fd.get("intent") ?? "draft") as keyof typeof LABEL | "print";
  const confirm = fd.get("confirm") === "1";
  let id: string | null = null;
  let message = "";
  try {
    const parsed = payloadSchema.safeParse(JSON.parse(String(fd.get("payload") ?? "{}")));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Vente incomplète." };
    const p = parsed.data;
    const ctx = await actionCtx("sales.create");
    if (ctx.s.depotId && !ctx.s.allDepots && p.depotId !== ctx.s.depotId) return { error: "Vous ne pouvez saisir que dans votre dépôt." };
    const lines = p.lines.filter((l) => l.quantity > 0);
    if (!lines.length) return { error: "Ajoutez au moins un article avec une quantité." };
    const wantsValidate = intent === "validate" || intent === "print";
    if (wantsValidate && !ctx.has("sales.validate")) return { error: "Votre profil ne permet pas de valider : enregistrez la vente comme commande, le gérant ou le caissier la validera." };
    const isOrder = intent === "order" || (!ctx.has("sales.validate") && intent === "draft");
    const d: SaleDraftInput = { depotId: p.depotId, date: new Date(p.date + "T00:00:00Z"), customerId: p.customerId, kind: p.kind, delivery: p.delivery, isOrder, targetDepotId: p.kind === "TRANSFER_OUT" ? p.targetDepotId : null, note: p.note, lines, packaging: p.packaging, rebate: p.rebate };
    await enforcePrices(ctx, d);
    const result = await prisma.$transaction(async (tx) => {
      await assertDateOpen(tx, ctx.s.tid, d.depotId, d.date, ctx.has("docs.supervise"));
      const saleId = await saveDraft(tx, ctx.s.tid, ctx.s.uid, p.id ?? null, d);
      if (!wantsValidate) return { saleId, number: null as string | null, creditForced: false };
      const v = await validateSale(tx, ctx.s.tid, saleId, { userId: ctx.s.uid, isManager: ctx.has("docs.supervise"), forceCredit: p.forceCredit, confirm, payment: p.payment });
      return { saleId, number: v.number, creditForced: v.creditForced };
    }, { timeout: 20000 });
    id = result.saleId;
    await audit(ctx, wantsValidate ? "validate" : p.id ? "update" : "create", "Sale", id, undefined, { number: result.number, intent, lines: lines.length });
    if (result.creditForced) await audit(ctx, "credit_forced", "Sale", id, undefined, { number: result.number });
    message = wantsValidate ? `Vente ${result.number} validée.` : LABEL[isOrder ? "order" : "draft"];
  } catch (e) {
    if (e instanceof NeedsConfirm) return { warnings: e.warnings };
    return errorState(e);
  }
  revalidatePath("/ventes");
  if (intent === "print") redirect(`/impression/vente/${id}?auto=1`);
  redirect(`/ventes/${id}?ok=${encodeURIComponent(message)}`);
}

/** Actions de la fiche vente : valider un brouillon, annuler la validation, annuler définitivement, supprimer, suivi de commande. */
export async function saleAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("id") ?? "");
  const op = String(fd.get("op") ?? "");
  const reason = String(fd.get("reason") ?? "").trim();
  let message = "";
  let target = `/ventes/${id}`;
  try {
    const need = op === "validate" ? "sales.validate" : op === "delete" || op === "prepared" ? "sales.create" : "sales.cancel";
    const ctx = await actionCtx(need);
    const sale = await ctx.db.sale.findFirst({ where: { id } });
    if (!sale) return { error: "Vente introuvable." };
    if (ctx.s.depotId && !ctx.s.allDepots && sale.depotId !== ctx.s.depotId) return { error: "Cette vente appartient à un autre dépôt." };
    if (op === "validate") {
      const r = await prisma.$transaction((tx) => validateSale(tx, ctx.s.tid, id, { userId: ctx.s.uid, isManager: ctx.has("docs.supervise"), forceCredit: fd.get("force") === "1", confirm: fd.get("confirm") === "1" }), { timeout: 20000 });
      await audit(ctx, "validate", "Sale", id, undefined, { number: r.number });
      message = `Vente ${r.number} validée.`;
    } else if (op === "unvalidate") {
      await prisma.$transaction(async (tx) => {
        await unvalidateSale(tx, ctx.s.tid, id, "annulez la validation");
        await tx.sale.update({ where: { id }, data: { status: "DRAFT", paymentStatus: "UNPAID", paid: 0, validatedAt: null, validatedById: null } });
      }, { timeout: 20000 });
      await audit(ctx, "unvalidate", "Sale", id, { status: "VALIDATED" }, { status: "DRAFT" });
      message = "Validation annulée : la vente est revenue en brouillon, le stock et les emballages sont rétablis.";
    } else if (op === "cancel") {
      if (reason.length < 3) return { error: "Indiquez le motif de l'annulation (obligatoire)." };
      await prisma.$transaction(async (tx) => {
        if (sale.status === "VALIDATED") await unvalidateSale(tx, ctx.s.tid, id, "annulez la vente");
        await tx.sale.update({ where: { id }, data: { status: "CANCELLED", cancelledById: ctx.s.uid, cancelledAt: new Date(), cancelReason: reason, orderStatus: sale.isOrder ? "REFUSED" : sale.orderStatus } });
      }, { timeout: 20000 });
      await audit(ctx, "cancel", "Sale", id, { status: sale.status }, { status: "CANCELLED", reason });
      message = "Vente annulée.";
    } else if (op === "delete") {
      if (sale.status !== "DRAFT") return { error: "Un document validé ne peut pas être supprimé : annulez-le avec un motif." };
      await prisma.$transaction(async (tx) => { await reverseStock(tx, ctx.s.tid, "Sale", id, "Suppression impossible"); await tx.sale.delete({ where: { id } }); });
      await audit(ctx, "delete", "Sale", id, { number: sale.number }, undefined);
      message = "Brouillon supprimé.";
      target = "/ventes";
    } else if (op === "prepared") {
      if (sale.status !== "DRAFT" || !sale.isOrder) return { error: "Seule une commande en attente peut être marquée préparée." };
      await ctx.db.sale.update({ where: { id }, data: { orderStatus: "PREPARED" } });
      await audit(ctx, "order_prepared", "Sale", id);
      message = "Commande marquée préparée.";
    } else return { error: "Action inconnue." };
  } catch (e) {
    if (e instanceof NeedsConfirm) return { warnings: e.warnings, values: { id, op, force: String(fd.get("force") ?? "") } };
    return errorState(e);
  }
  revalidatePath("/ventes");
  redirect(`${target}?ok=${encodeURIComponent(message)}`);
}
