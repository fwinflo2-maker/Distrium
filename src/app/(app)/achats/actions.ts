"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { actionCtx, audit } from "@/lib/auth";
import { errorState, formValues, parseNumber, type FormState } from "@/lib/forms";
import { RuleError } from "@/lib/services/ledger";
import { NeedsConfirm } from "@/lib/services/sales";
import { assertDateOpen } from "@/lib/services/ledger";
import { cancelSupplierPayment, paySupplier, savePurchaseDraft, unvalidatePurchase, validatePurchase } from "@/lib/services/purchases";

const num = z.coerce.number().finite().min(0);
const schema = z.object({
  id: z.string().nullish(),
  depotId: z.string().min(1, "Choisissez le dépôt."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  supplierId: z.string().min(1, "Choisissez le fournisseur."),
  deliveryNoteRef: z.string().max(80).nullish(), invoiceRef: z.string().max(80).nullish(), note: z.string().max(500).nullish(),
  lines: z.array(z.object({ articleId: z.string(), qtyOrdered: num, qtyReceived: num, unitPrice: num })),
  packaging: z.array(z.object({ packagingId: z.string(), returnedEmpty: num, receivedFull: num })),
  loadingFees: num.nullish(),
});

export async function savePurchase(_: FormState, fd: FormData): Promise<FormState> {
  const intent = String(fd.get("intent") ?? "draft");
  const confirm = fd.get("confirm") === "1";
  let id = "", msg = "";
  try {
    const parsed = schema.safeParse(JSON.parse(String(fd.get("payload") ?? "{}")));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Achat incomplet." };
    const p = parsed.data;
    const ctx = await actionCtx("purchases.create");
    if (ctx.s.depotId && !ctx.s.allDepots && p.depotId !== ctx.s.depotId) return { error: "Vous ne pouvez saisir que dans votre dépôt." };
    const company = await ctx.db.company.findFirst();
    const settings = (company?.settings ?? {}) as { purchases?: { storekeeperValidates?: boolean } };
    const canValidate = ctx.has("purchases.validate") || (ctx.s.role === "STOREKEEPER" && !!settings.purchases?.storekeeperValidates);
    if (intent === "validate" && !canValidate) return { error: "Votre profil ne permet pas de valider une réception : enregistrez-la en brouillon, le gérant la validera." };
    const lines = p.lines.filter((l) => l.qtyReceived > 0 || l.qtyOrdered > 0);
    const r = await prisma.$transaction(async (tx) => {
      await assertDateOpen(tx, ctx.s.tid, p.depotId, new Date(p.date + "T00:00:00Z"), ctx.has("docs.supervise"));
      const pid = await savePurchaseDraft(tx, ctx.s.tid, ctx.s.uid, p.id ?? null, { ...p, date: new Date(p.date + "T00:00:00Z"), lines });
      if (intent !== "validate") return { pid, number: null as string | null, priceChanges: [] as unknown[] };
      const v = await validatePurchase(tx, ctx.s.tid, pid, ctx.s.uid, confirm);
      return { pid, ...v };
    }, { timeout: 20000 });
    id = r.pid;
    await audit(ctx, intent === "validate" ? "validate" : p.id ? "update" : "create", "Purchase", id, undefined, { number: r.number, lines: lines.length });
    if (r.priceChanges.length) await audit(ctx, "price_change", "Purchase", id, undefined, r.priceChanges);
    msg = intent === "validate" ? `Réception ${r.number} validée : le stock est à jour.` : "Brouillon enregistré.";
  } catch (e) {
    if (e instanceof NeedsConfirm) return { warnings: e.warnings };
    return errorState(e);
  }
  revalidatePath("/achats");
  redirect(`/achats/${id}?ok=${encodeURIComponent(msg)}`);
}

export async function purchaseAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("id") ?? ""), op = String(fd.get("op") ?? ""), reason = String(fd.get("reason") ?? "").trim();
  let target = `/achats/${id}`, msg = "";
  try {
    const ctx = await actionCtx(op === "delete" ? "purchases.create" : op === "pay" || op === "unpay" ? "purchases.pay" : "purchases.validate");
    const p = await ctx.db.purchase.findFirst({ where: { id } });
    if (!p) return { error: "Achat introuvable." };
    if (op === "validate") {
      const r = await prisma.$transaction((tx) => validatePurchase(tx, ctx.s.tid, id, ctx.s.uid, fd.get("confirm") === "1"), { timeout: 20000 });
      await audit(ctx, "validate", "Purchase", id, undefined, { number: r.number });
      msg = `Réception ${r.number} validée.`;
    } else if (op === "unvalidate" || op === "cancel") {
      if (op === "cancel" && reason.length < 3) return { error: "Indiquez le motif de l'annulation (obligatoire)." };
      await prisma.$transaction(async (tx) => {
        if (p.status === "VALIDATED") await unvalidatePurchase(tx, ctx.s.tid, id);
        await tx.purchase.update({ where: { id }, data: op === "cancel" ? { status: "CANCELLED", cancelledById: ctx.s.uid, cancelledAt: new Date(), cancelReason: reason } : { status: "DRAFT", validatedAt: null, validatedById: null } });
      }, { timeout: 20000 });
      await audit(ctx, op, "Purchase", id, { status: p.status }, { reason });
      msg = op === "cancel" ? "Achat annulé." : "Validation annulée : les entrées en stock et les mouvements d'emballages sont retirés.";
    } else if (op === "delete") {
      if (p.status !== "DRAFT") return { error: "Un document validé ne peut pas être supprimé : annulez-le avec un motif." };
      await ctx.db.purchase.delete({ where: { id } });
      await audit(ctx, "delete", "Purchase", id);
      msg = "Brouillon supprimé."; target = "/achats";
    } else if (op === "pay") {
      const amount = parseNumber(fd.get("amount"));
      if (amount == null || Number.isNaN(amount)) return { error: "Saisissez le montant du règlement." };
      const sp = await prisma.$transaction((tx) => paySupplier(tx, ctx.s.tid, ctx.s.uid, id, amount, String(fd.get("mode") ?? "transfer"), String(fd.get("reference") ?? "").trim() || null), { timeout: 20000 });
      await audit(ctx, "create", "SupplierPayment", sp.id, undefined, { amount, purchase: p.number });
      msg = "Règlement fournisseur enregistré.";
    } else if (op === "unpay") {
      if (reason.length < 3) return { error: "Indiquez le motif." };
      await prisma.$transaction((tx) => cancelSupplierPayment(tx, ctx.s.tid, ctx.s.uid, String(fd.get("paymentId")), reason));
      await audit(ctx, "cancel", "SupplierPayment", String(fd.get("paymentId")), undefined, { reason });
      msg = "Règlement annulé.";
    } else throw new RuleError("Action inconnue.");
  } catch (e) {
    if (e instanceof NeedsConfirm) return { warnings: e.warnings, values: formValues(fd) };
    return errorState(e);
  }
  revalidatePath("/achats");
  redirect(`${target}?ok=${encodeURIComponent(msg)}`);
}
