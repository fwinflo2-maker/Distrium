"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { actionCtx, audit } from "@/lib/auth";
import { errorState, formValues, parseForm, parseNumber, zf, type FormState } from "@/lib/forms";
import { readSettings } from "@/lib/settings";
import { DENOMINATIONS, countTotal } from "@/lib/flows";
import { closeCashSession, nextNumber, openCashSession, requireCash, RuleError, sessionBalance } from "@/lib/services/ledger";
import { workDate } from "@/lib/services/dashboard";

const back = (path: string, msg: string) => { revalidatePath("/caisse"); redirect(`${path}?ok=${encodeURIComponent(msg)}`); };

function ownDepot(ctx: Awaited<ReturnType<typeof actionCtx>>, depotId: string) {
  if (ctx.s.depotId && !ctx.s.allDepots && depotId !== ctx.s.depotId) throw new RuleError("Vous ne pouvez agir que sur la caisse de votre dépôt.");
}

export async function openCash(_: FormState, fd: FormData): Promise<FormState> {
  const values = formValues(fd);
  const p = parseForm(z.object({ depotId: zf.text("Choisissez le dépôt."), openingFloat: zf.money("Saisissez le fond de caisse (0 si vide).") }), fd);
  if ("state" in p) return p.state;
  try {
    const ctx = await actionCtx("cash.operate");
    ownDepot(ctx, p.data.depotId);
    const s = await prisma.$transaction(async (tx) => {
      if (await openCashSession(tx, ctx.s.tid, p.data.depotId, ctx.s.uid)) throw new RuleError("Une caisse est déjà ouverte pour ce dépôt : clôturez-la d'abord.");
      return tx.cashSession.create({ data: { tenantId: ctx.s.tid, depotId: p.data.depotId, userId: ctx.s.uid, openingFloat: p.data.openingFloat } });
    });
    await audit(ctx, "cash_open", "CashSession", s.id, undefined, { openingFloat: p.data.openingFloat });
  } catch (e) { return errorState(e, values); }
  back("/caisse", "Caisse ouverte.");
  return {};
}

export async function closeCash(_: FormState, fd: FormData): Promise<FormState> {
  const values = formValues(fd);
  const id = String(fd.get("sessionId") ?? "");
  const count: Record<string, number> = {};
  for (const d of [...DENOMINATIONS.map(String), "coins"]) { const v = parseNumber(fd.get(`n${d}`)); if (v != null && !Number.isNaN(v) && v > 0) count[d] = v; }
  const mobile = parseNumber(fd.get("mobile")) ?? 0;
  const reason = String(fd.get("reason") ?? "").trim();
  try {
    const ctx = await actionCtx("cash.operate");
    const r = await prisma.$transaction(async (tx) => {
      const s = await tx.cashSession.findFirst({ where: { id, tenantId: ctx.s.tid, closedAt: null } });
      if (!s) throw new RuleError("Cette caisse est déjà clôturée.");
      ownDepot(ctx, s.depotId);
      return closeCashSession(tx, ctx.s.tid, s.id, { counted: countTotal(count), reason, countDetail: { ...count, mobile } });
    });
    if (r.needReason) return { error: `Écart de ${r.diff > 0 ? "+" : ""}${r.diff} entre le compté (${r.counted}) et le théorique (${r.expected}) : il dépasse le seuil, indiquez-en le motif.`, fieldErrors: { reason: "Motif obligatoire pour cet écart." }, values };
    await audit(ctx, "cash_close", "CashSession", id, undefined, { expected: r.expected, counted: r.counted, difference: r.diff, reason });
  } catch (e) { return errorState(e, values); }
  back("/caisse", "Caisse clôturée.");
  return {};
}

const entrySchema = z.object({
  depotId: zf.text("Choisissez le dépôt."),
  kind: z.enum(["in", "out"], { error: "Choisissez entrée ou dépense." }),
  category: zf.text("Choisissez une catégorie."),
  amount: zf.money("Saisissez le montant.").refine((v) => v > 0, "Le montant doit être supérieur à zéro."),
  mode: zf.text("Choisissez le mode."),
  label: zf.text("Saisissez un libellé (ex. « Carburant camion »)."),
  attachmentUrl: zf.opt(),
});

/** Entrée ou dépense de caisse (§ 7.8.2) ; au-delà du plafond caissier, la dépense attend le gérant (RG-CAI-01). */
export async function saveCashEntry(_: FormState, fd: FormData): Promise<FormState> {
  const values = formValues(fd);
  const p = parseForm(entrySchema, fd);
  if ("state" in p) return p.state;
  const d = p.data;
  let msg = "";
  try {
    const ctx = await actionCtx("cash.operate");
    ownDepot(ctx, d.depotId);
    const r = await prisma.$transaction(async (tx) => {
      const session = d.mode === "cash" ? await requireCash(tx, ctx.s.tid, d.depotId, ctx.s.uid) : null;
      const company = await tx.company.findUnique({ where: { tenantId: ctx.s.tid } });
      const cfg = readSettings(company?.settings);
      const toValidate = d.kind === "out" && d.amount > cfg.cash.cashierExpenseCap && !ctx.has("cash.supervise");
      if (d.kind === "out" && d.mode === "cash" && !toValidate) {
        const bal = await sessionBalance(tx, ctx.s.tid, session!.id);
        if (bal.expected < d.amount) throw new RuleError(`Espèces insuffisantes en caisse : solde théorique ${bal.expected}.`);
      }
      const date = workDate();
      const number = d.kind === "out" ? await nextNumber(tx, ctx.s.tid, "DEP", d.depotId, date) : null;
      const e = await tx.cashEntry.create({ data: { tenantId: ctx.s.tid, depotId: d.depotId, cashSessionId: session?.id ?? null, date, kind: d.kind, category: d.category, amount: d.amount, mode: d.mode, label: d.label, attachmentUrl: d.attachmentUrl, number, status: toValidate ? "to_validate" : "validated", createdById: ctx.s.uid } });
      return { e, toValidate };
    });
    await audit(ctx, "create", "CashEntry", r.e.id, undefined, { kind: d.kind, amount: d.amount, category: d.category, status: r.e.status });
    msg = r.toValidate ? "Dépense enregistrée : elle dépasse votre plafond et attend la validation du gérant." : d.kind === "in" ? "Entrée enregistrée." : "Dépense enregistrée.";
  } catch (e) { return errorState(e, values); }
  back("/caisse/mouvements", msg);
  return {};
}

/** Valider ou annuler une dépense, valider un versement bancaire. */
export async function cashEntryAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("id") ?? ""), op = String(fd.get("op") ?? ""), reason = String(fd.get("reason") ?? "").trim();
  let path = "/caisse/mouvements", msg = "";
  try {
    const ctx = await actionCtx(op === "bank_validate" ? "bank.validate" : op === "validate" ? "cash.supervise" : "cash.operate");
    const e = await ctx.db.cashEntry.findFirst({ where: { id } });
    if (!e) return { error: "Mouvement introuvable." };
    if (e.kind === "bank_deposit") path = "/caisse/versements";
    if (op === "validate") {
      if (e.status !== "to_validate" || e.kind !== "out") return { error: "Cette dépense n'attend pas de validation." };
      if (e.cashSessionId) {
        const s = await ctx.db.cashSession.findFirst({ where: { id: e.cashSessionId } });
        if (s?.closedAt) return { error: "La caisse de cette dépense est clôturée : enregistrez une nouvelle dépense sur la caisse ouverte." };
      }
      await ctx.db.cashEntry.update({ where: { id }, data: { status: "validated", validatedById: ctx.s.uid, validatedAt: new Date() } });
      msg = "Dépense validée.";
    } else if (op === "bank_validate") {
      if (e.kind !== "bank_deposit" || e.validatedAt) return { error: "Ce versement est déjà validé." };
      await ctx.db.cashEntry.update({ where: { id }, data: { status: "validated", validatedById: ctx.s.uid, validatedAt: new Date() } });
      msg = "Versement validé : il figure sur le relevé bancaire.";
    } else if (op === "cancel") {
      if (reason.length < 3) return { error: "Indiquez le motif de l'annulation." };
      if (e.status === "cancelled") return { error: "Déjà annulé." };
      if (e.cashSessionId) {
        const s = await ctx.db.cashSession.findFirst({ where: { id: e.cashSessionId } });
        if (s?.closedAt) return { error: "La caisse de ce mouvement est clôturée : il ne peut plus être annulé." };
      }
      if (e.sourceType) return { error: "Ce mouvement provient d'un autre document : annulez ce document." };
      await ctx.db.cashEntry.update({ where: { id }, data: { status: "cancelled", cancelReason: reason } });
      msg = "Mouvement annulé.";
    } else return { error: "Action inconnue." };
    await audit(ctx, op, "CashEntry", id, { status: e.status }, { reason });
  } catch (err) { return errorState(err); }
  back(path, msg);
  return {};
}

/** Versement bancaire (§ 7.8.3) : sort de la caisse, validé par le comptable à réception du relevé. */
export async function saveBankDeposit(_: FormState, fd: FormData): Promise<FormState> {
  const values = formValues(fd);
  const p = parseForm(z.object({
    depotId: zf.text("Choisissez le dépôt."), bankName: zf.text("Saisissez la banque."),
    amount: zf.money("Saisissez le montant en espèces (0 si aucun)."), chequeAmount: zf.money("Saisissez le montant en chèques (0 si aucun)."),
    reference: zf.text("Saisissez la référence du bordereau."), attachmentUrl: zf.opt(),
  }), fd);
  if ("state" in p) return p.state;
  const d = p.data;
  if (d.amount + d.chequeAmount <= 0) return { error: "Saisissez un montant en espèces ou en chèques.", values };
  try {
    const ctx = await actionCtx("bank.deposit");
    ownDepot(ctx, d.depotId);
    const e = await prisma.$transaction(async (tx) => {
      const session = await requireCash(tx, ctx.s.tid, d.depotId, ctx.s.uid);
      const bal = await sessionBalance(tx, ctx.s.tid, session.id);
      if (d.amount > bal.expected + 0.005) throw new RuleError(`Espèces insuffisantes en caisse pour ce versement : solde théorique ${bal.expected}.`);
      const date = workDate();
      return tx.cashEntry.create({ data: { tenantId: ctx.s.tid, depotId: d.depotId, cashSessionId: session.id, date, kind: "bank_deposit", category: "Versement bancaire", amount: d.amount, chequeAmount: d.chequeAmount, mode: "cash", label: `Versement ${d.bankName}`, bankName: d.bankName, reference: d.reference, attachmentUrl: d.attachmentUrl, number: await nextNumber(tx, ctx.s.tid, "VER", d.depotId, date), status: "to_validate", createdById: ctx.s.uid } });
    });
    await audit(ctx, "create", "CashEntry", e.id, undefined, { kind: "bank_deposit", amount: d.amount, cheques: d.chequeAmount });
  } catch (e) { return errorState(e, values); }
  back("/caisse/versements", "Versement enregistré : il attend la validation du comptable.");
  return {};
}
