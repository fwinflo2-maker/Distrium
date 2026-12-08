"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { actionCtx, audit } from "@/lib/auth";
import { errorState, formValues, parseForm, zf, type FormState } from "@/lib/forms";
import { recordPayment, reversePayment } from "@/lib/services/ledger";
import { workDate } from "@/lib/services/dashboard";

const schema = z.object({
  customerId: zf.text("Choisissez le client."),
  depotId: zf.text("Choisissez le dépôt."),
  amount: zf.money("Saisissez le montant reçu.").refine((v) => v > 0, "Le montant doit être supérieur à zéro."),
  mode: zf.text("Choisissez le mode de paiement."),
  reference: zf.opt(),
});

export async function createPayment(_: FormState, fd: FormData): Promise<FormState> {
  const values = formValues(fd);
  const p = parseForm(schema, fd);
  if ("state" in p) return p.state;
  const d = p.data;
  const chosen = fd.getAll("sale").map(String).filter(Boolean);
  if ((d.mode === "mobile_money" || d.mode === "cheque") && !d.reference)
    return { error: "Certains champs sont à corriger.", fieldErrors: { reference: d.mode === "cheque" ? "Saisissez le n° du chèque." : "Saisissez le n° de transaction Mobile Money." }, values };
  let id = "";
  try {
    const ctx = await actionCtx("payments.create");
    if (ctx.s.depotId && !ctx.s.allDepots && d.depotId !== ctx.s.depotId) return { error: "Vous ne pouvez encaisser que dans votre dépôt.", values };
    if (ctx.has("customers.own") && !(await ctx.db.customer.findFirst({ where: { id: d.customerId, salesRepId: ctx.s.uid } }))) return { error: "Ce client n'est pas dans votre portefeuille.", values };
    const company = await ctx.db.company.findFirst({ select: { currencyDecimals: true } });
    const r = await prisma.$transaction((tx) => recordPayment(tx, {
      tid: ctx.s.tid, depotId: d.depotId, customerId: d.customerId, amount: d.amount, mode: d.mode, reference: d.reference, date: workDate(), userId: ctx.s.uid,
      saleIds: chosen.length ? chosen : undefined, decimals: company?.currencyDecimals ?? 0,
    }), { timeout: 20000 });
    id = r.payment.id;
    await audit(ctx, "create", "Payment", id, undefined, { number: r.payment.number, amount: d.amount, mode: d.mode, surplus: r.surplus });
  } catch (e) { return errorState(e, values); }
  revalidatePath("/encaissements");
  redirect(`/encaissements/${id}?ok=${encodeURIComponent("Paiement enregistré.")}`);
}

export async function cancelPayment(_: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("id") ?? "");
  const reason = String(fd.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Indiquez le motif de l'annulation (obligatoire)." };
  try {
    const ctx = await actionCtx("payments.cancel");
    const p = await prisma.$transaction((tx) => reversePayment(tx, ctx.s.tid, id, ctx.s.uid, reason), { timeout: 20000 });
    await audit(ctx, "cancel", "Payment", id, { status: "VALIDATED", amount: Number(p.amount) }, { status: "CANCELLED", reason });
  } catch (e) { return errorState(e); }
  revalidatePath("/encaissements");
  redirect(`/encaissements/${id}?ok=${encodeURIComponent("Paiement annulé : le reste dû des ventes concernées est rétabli.")}`);
}
