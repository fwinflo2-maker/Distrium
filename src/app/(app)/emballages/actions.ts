"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { actionCtx, audit } from "@/lib/auth";
import { errorState, parseNumber, type FormState } from "@/lib/forms";
import { workDate } from "@/lib/services/dashboard";
import { cancelReturn, deleteBreakage, recordBreakage, saveReturn } from "@/lib/services/packaging";

const qty = z.coerce.number().finite().min(0);
const schema = z.object({
  depotId: z.string().min(1, "Choisissez le dépôt."),
  customerId: z.string().min(1, "Choisissez le client."),
  refundMode: z.enum(["cash", "debt", "credit"]),
  lines: z.array(z.object({ packagingId: z.string(), goodQty: qty, brokenQty: qty })),
});

export async function saveReturnAction(_: FormState, fd: FormData): Promise<FormState> {
  let id = "", msg = "";
  try {
    const parsed = schema.safeParse(JSON.parse(String(fd.get("payload") ?? "{}")));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Retour incomplet." };
    const ctx = await actionCtx("packaging.return");
    if (ctx.s.depotId && !ctx.s.allDepots && parsed.data.depotId !== ctx.s.depotId) return { error: "Vous ne pouvez saisir que dans votre dépôt." };
    const r = await prisma.$transaction((tx) => saveReturn(tx, ctx.s.tid, ctx.s.uid, parsed.data), { timeout: 20000 });
    id = r.id;
    await audit(ctx, "create", "PackagingReturn", id, undefined, { number: r.number, refund: r.refund });
    msg = `Retour ${r.number} enregistré.`;
  } catch (e) { return errorState(e); }
  revalidatePath("/emballages");
  redirect(`/emballages/retour/${id}?ok=${encodeURIComponent(msg)}`);
}

export async function returnAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("id") ?? ""), reason = String(fd.get("reason") ?? "").trim();
  try {
    if (reason.length < 3) return { error: "Indiquez le motif de l'annulation (obligatoire)." };
    const ctx = await actionCtx("packaging.manage");
    await prisma.$transaction((tx) => cancelReturn(tx, ctx.s.tid, ctx.s.uid, id, reason), { timeout: 20000 });
    await audit(ctx, "cancel", "PackagingReturn", id, undefined, { reason });
  } catch (e) { return errorState(e); }
  revalidatePath("/emballages");
  redirect(`/emballages/retour/${id}?ok=${encodeURIComponent("Retour annulé : les soldes sont rétablis.")}`);
}

export async function breakageAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const ctx = await actionCtx("packaging.manage");
    if (fd.get("op") === "delete") {
      const id = String(fd.get("id"));
      await prisma.$transaction((tx) => deleteBreakage(tx, ctx.s.tid, id));
      await audit(ctx, "delete", "PackagingBreakage", id);
    } else {
      const quantity = parseNumber(fd.get("quantity")) ?? 0;
      const depotId = String(fd.get("depotId") ?? ""), packagingId = String(fd.get("packagingId") ?? ""), cause = String(fd.get("cause") ?? "handling");
      if (!packagingId) return { error: "Choisissez l'emballage.", fieldErrors: { packagingId: "Obligatoire" } };
      if (ctx.s.depotId && !ctx.s.allDepots && depotId !== ctx.s.depotId) return { error: "Vous ne pouvez saisir que dans votre dépôt." };
      const b = await prisma.$transaction((tx) => recordBreakage(tx, ctx.s.tid, ctx.s.uid, { depotId, packagingId, quantity, cause, date: workDate() }));
      await audit(ctx, "create", "PackagingBreakage", b.id, undefined, { quantity, cause });
    }
  } catch (e) { return errorState(e); }
  revalidatePath("/emballages/casse");
  redirect(`/emballages/casse?ok=${encodeURIComponent(fd.get("op") === "delete" ? "Casse supprimée." : "Casse enregistrée : le stock de vides est à jour.")}`);
}
