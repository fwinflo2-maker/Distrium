"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { actionCtx, audit } from "@/lib/auth";
import { errorState, parseNumber, type FormState } from "@/lib/forms";
import { RuleError } from "@/lib/services/ledger";
import { cancelInventory, cancelLoss, createInventory, createLoss, fridgeTransfer, saveCounts, validateInventory, validateLoss } from "@/lib/services/stock";

const own = (ctx: Awaited<ReturnType<typeof actionCtx>>, depotId: string) => { if (ctx.s.depotId && !ctx.s.allDepots && depotId !== ctx.s.depotId) throw new RuleError("Vous ne pouvez saisir que dans votre dépôt."); };

export async function inventoryAction(_: FormState, fd: FormData): Promise<FormState> {
  const op = String(fd.get("op") ?? ""), reason = String(fd.get("reason") ?? "").trim();
  let id = String(fd.get("id") ?? ""), msg = "";
  try {
    if (op === "create") {
      const ctx = await actionCtx("stock.adjust");
      const depotId = String(fd.get("depotId") ?? "");
      own(ctx, depotId);
      const target = fd.get("target") === "packaging" ? "packaging" : "articles";
      const inv = await prisma.$transaction((tx) => createInventory(tx, ctx.s.tid, ctx.s.uid, { depotId, target, categoryId: String(fd.get("categoryId") ?? "") || null, note: String(fd.get("note") ?? "") || null }), { timeout: 20000 });
      id = inv.id;
      await audit(ctx, "create", "Inventory", id, undefined, { target });
      msg = "Inventaire ouvert : saisissez les quantités comptées.";
    } else if (op === "count" || op === "validate") {
      const ctx = await actionCtx(op === "validate" ? "stock.validate" : "stock.adjust");
      const counts: Record<string, number | null> = {};
      for (const [k, v] of fd.entries()) if (k.startsWith("c_")) { const s = String(v).trim(); counts[k.slice(2)] = s === "" ? null : parseNumber(s) ?? null; }
      const r = await prisma.$transaction(async (tx) => {
        if (Object.keys(counts).length) await saveCounts(tx, ctx.s.tid, id, counts);
        return op === "validate" ? validateInventory(tx, ctx.s.tid, id, ctx.s.uid) : null;
      }, { timeout: 30000 });
      await audit(ctx, op === "validate" ? "validate" : "update", "Inventory", id, undefined, r ?? undefined);
      msg = r ? `Inventaire ${r.number} validé : le stock est ajusté.${r.missing ? ` ${r.missing} ligne(s) non comptée(s) laissée(s) sans ajustement.` : ""}` : "Comptage enregistré.";
    } else if (op === "cancel") {
      if (reason.length < 3) return { error: "Indiquez le motif de l'annulation (obligatoire)." };
      const ctx = await actionCtx("stock.validate");
      await prisma.$transaction((tx) => cancelInventory(tx, ctx.s.tid, id, ctx.s.uid, reason), { timeout: 30000 });
      await audit(ctx, "cancel", "Inventory", id, undefined, { reason });
      msg = "Inventaire annulé.";
    } else return { error: "Action inconnue." };
  } catch (e) { return errorState(e); }
  revalidatePath("/stock");
  redirect(`/stock/inventaires/${id}?ok=${encodeURIComponent(msg)}`);
}

export async function lossAction(_: FormState, fd: FormData): Promise<FormState> {
  const op = String(fd.get("op") ?? ""), id = String(fd.get("id") ?? ""), reason = String(fd.get("reason") ?? "").trim();
  let msg = "";
  try {
    if (op === "create") {
      const ctx = await actionCtx("stock.adjust");
      const depotId = String(fd.get("depotId") ?? "");
      own(ctx, depotId);
      const articleId = String(fd.get("articleId") ?? "");
      if (!articleId) return { error: "Choisissez l'article.", fieldErrors: { articleId: "Obligatoire" } };
      const quantity = parseNumber(fd.get("quantity")) ?? 0;
      const l = await prisma.$transaction(async (tx) => {
        const loss = await createLoss(tx, ctx.s.tid, ctx.s.uid, { depotId, articleId, quantity, reason: String(fd.get("lossReason") ?? "other"), note: String(fd.get("note") ?? "") || null });
        const number = ctx.has("stock.validate") ? await validateLoss(tx, ctx.s.tid, loss.id, ctx.s.uid) : null;
        return { id: loss.id, number };
      });
      await audit(ctx, "create", "Loss", l.id, undefined, { quantity, number: l.number });
      msg = l.number ? `Perte ${l.number} enregistrée : le stock est à jour.` : "Perte enregistrée : elle sortira du stock après validation par le gérant.";
    } else if (op === "validate") {
      const ctx = await actionCtx("stock.validate");
      const number = await prisma.$transaction((tx) => validateLoss(tx, ctx.s.tid, id, ctx.s.uid));
      await audit(ctx, "validate", "Loss", id, undefined, { number });
      msg = `Perte ${number} validée.`;
    } else if (op === "cancel") {
      if (reason.length < 3) return { error: "Indiquez le motif (obligatoire)." };
      const ctx = await actionCtx("stock.validate");
      await prisma.$transaction((tx) => cancelLoss(tx, ctx.s.tid, id, ctx.s.uid, reason));
      await audit(ctx, "cancel", "Loss", id, undefined, { reason });
      msg = "Perte annulée.";
    } else return { error: "Action inconnue." };
  } catch (e) { return errorState(e); }
  revalidatePath("/stock");
  redirect(`/stock/pertes?ok=${encodeURIComponent(msg)}`);
}

export async function fridgeAction(_: FormState, fd: FormData): Promise<FormState> {
  let msg = "";
  try {
    const ctx = await actionCtx("stock.adjust");
    const depotId = String(fd.get("depotId") ?? "");
    own(ctx, depotId);
    const q = parseNumber(fd.get("quantity")) ?? 0;
    const dir = fd.get("dir") === "out" ? -1 : 1;
    const articleId = String(fd.get("articleId") ?? "");
    await prisma.$transaction((tx) => fridgeTransfer(tx, ctx.s.tid, ctx.s.uid, { depotId, articleId, qty: dir * q }));
    await audit(ctx, "create", "FridgeTransfer", articleId, undefined, { qty: dir * q });
    msg = dir > 0 ? "Transfert vers le frigo enregistré." : "Retour au stock principal enregistré.";
  } catch (e) { return errorState(e); }
  revalidatePath("/stock/frigo");
  redirect(`/stock/frigo?ok=${encodeURIComponent(msg)}`);
}
