"use server";
import { unstable_rethrow } from "next/navigation";
import { settleInGoods } from "@/lib/services/rebateGoods";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { actionCtx, audit } from "@/lib/auth";
import { errorState, parseNumber, type FormState } from "@/lib/forms";
import { RuleError } from "@/lib/services/ledger";
import { calculatePeriod, cancelStatement, settleStatement, validateStatement } from "@/lib/services/rebates";

const num = z.coerce.number().finite().min(0);
const ids = z.array(z.string()).default([]);
const rule = z.object({
  id: z.string().nullish(),
  name: z.string().trim().min(2, "Donnez un nom à la règle."),
  direction: z.enum(["received", "granted"]),
  method: z.enum(["per_unit", "percent", "tiers", "target"]),
  basis: z.enum(["quantity", "amount"]),
  value: num,
  tiers: z.array(z.object({ from: num, value: num })).default([]),
  tierMode: z.enum(["whole", "progressive"]).default("progressive"),
  target: num.nullish(),
  filters: z.object({ supplierIds: ids, categoryIds: ids, articleIds: ids, customerTypeIds: ids, customerIds: ids }),
  period: z.enum(["operation", "monthly", "quarterly", "yearly"]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Indiquez la date de début."),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  upToDate: z.boolean().default(false),
  minReturnPct: num.max(100, "100 % au maximum.").nullish(),
  exclusive: z.boolean().default(false),
  active: z.boolean().default(true),
});

export async function saveRule(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const parsed = rule.safeParse(JSON.parse(String(fd.get("payload") ?? "{}")));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Règle incomplète." };
    const r = parsed.data;
    const ctx = await actionCtx("rebates.manage");
    if (r.method === "tiers" && !r.tiers.length) return { error: "Ajoutez au moins un palier." };
    if (r.method === "target" && !r.target) return { error: "Indiquez l'objectif à atteindre." };
    if (r.method !== "tiers" && !(r.value > 0)) return { error: "Indiquez la valeur de la ristourne." };
    if (r.endDate && r.endDate < r.startDate) return { error: "La date de fin précède la date de début." };
    const conditions = r.direction === "granted" && (r.upToDate || r.minReturnPct) ? { upToDate: r.upToDate, minReturnPct: r.minReturnPct ?? undefined } : Prisma.JsonNull;
    const data = {
      name: r.name, direction: r.direction, method: r.method, basis: r.method === "per_unit" ? "quantity" : r.method === "percent" ? "amount" : r.basis,
      value: r.method === "tiers" ? 0 : r.value, tiers: r.method === "tiers" ? [...r.tiers].sort((a, b) => a.from - b.from) : Prisma.JsonNull,
      tierMode: r.method === "tiers" ? r.tierMode : null, target: r.method === "target" ? r.target : null, filters: r.filters, period: r.period,
      startDate: new Date(r.startDate + "T00:00:00Z"), endDate: r.endDate ? new Date(r.endDate + "T00:00:00Z") : null, conditions, exclusive: r.exclusive, active: r.active,
    };
    let id = r.id ?? "";
    if (id) {
      const before = await ctx.db.rebateRule.findFirst({ where: { id } });
      if (!before) return { error: "Règle introuvable." };
      await prisma.rebateRule.update({ where: { id }, data });
      await audit(ctx, "update", "RebateRule", id, before, data);
    } else {
      id = (await prisma.rebateRule.create({ data: { ...data, tenantId: ctx.s.tid } })).id;
      await audit(ctx, "create", "RebateRule", id, undefined, data);
    }
  } catch (e) { return errorState(e); }
  revalidatePath("/ristournes");
  redirect(`/ristournes/regles?ok=${encodeURIComponent("Règle enregistrée. Les relevés déjà validés ne changent pas.")}`);
}

export async function statementAction(_: FormState, fd: FormData): Promise<FormState> {
  const op = String(fd.get("op") ?? ""), id = String(fd.get("id") ?? ""), reason = String(fd.get("reason") ?? "").trim();
  let target = `/ristournes/${id}`, msg = "";
  try {
    if (op === "calculate") {
      const ctx = await actionCtx("rebates.manage");
      const direction = fd.get("direction") === "granted" ? "granted" : "received";
      const month = String(fd.get("month") ?? "");
      if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Choisissez le mois à calculer." };
      const r = await prisma.$transaction((tx) => calculatePeriod(tx, ctx.s.tid, direction, new Date(month + "-01T00:00:00Z")), { timeout: 60000 });
      await audit(ctx, "create", "RebateStatement", month, undefined, { direction, ...r });
      msg = `${r.created} relevé(s) calculé(s).${r.frozen ? ` ${r.frozen} relevé(s) déjà validé(s), laissé(s) tels quels.` : ""}`;
      target = direction === "granted" ? "/ristournes/reverser" : "/ristournes";
    } else if (op === "validate") {
      const ctx = await actionCtx("rebates.manage");
      await prisma.$transaction((tx) => validateStatement(tx, ctx.s.tid, id, ctx.s.uid));
      await audit(ctx, "validate", "RebateStatement", id);
      msg = "Relevé validé : son montant est figé.";
    } else if (op === "cancel") {
      if (reason.length < 3) return { error: "Indiquez le motif de l'annulation (obligatoire)." };
      const ctx = await actionCtx("rebates.manage");
      await prisma.$transaction((tx) => cancelStatement(tx, ctx.s.tid, id, reason));
      await audit(ctx, "cancel", "RebateStatement", id, undefined, { reason });
      msg = "Relevé annulé.";
    } else if (op === "settle") {
      const ctx = await actionCtx("rebates.settle");
      const amount = parseNumber(fd.get("amount")) ?? 0;
      if (Number.isNaN(amount)) return { error: "Montant invalide." };
      const depotId = ctx.s.depotId ?? (await ctx.db.depot.findFirst({ where: { active: true, isVehicle: false }, orderBy: { code: "asc" } }))?.id;
      if (!depotId) throw new RuleError("Aucun dépôt actif.");
      if (fd.get("mode") === "goods") {
        const qty = parseNumber(fd.get("qty")) ?? 0;
        const sold = await prisma.$transaction((tx) => settleInGoods(tx, ctx.s.tid, ctx.s.uid, id, { depotId, articleId: String(fd.get("articleId") ?? ""), qty: Number.isNaN(qty) ? 0 : qty }), { timeout: 30000 });
        await audit(ctx, "update", "RebateStatement", id, undefined, { settle: sold.value, sale: sold.number });
        revalidatePath("/ristournes");
        redirect(`/ristournes/${id}?ok=${encodeURIComponent(`Marchandise sortie avec la vente ${sold.number}.`)}`);
      }
      await prisma.$transaction((tx) => settleStatement(tx, ctx.s.tid, ctx.s.uid, id, {
        depotId, amount, mode: String(fd.get("mode") ?? "transfer"), reference: String(fd.get("reference") ?? "").trim() || null,
        note: String(fd.get("note") ?? "").trim() || null, close: fd.get("close") === "on",
      }));
      await audit(ctx, "update", "RebateStatement", id, undefined, { settle: amount });
      msg = "Règlement enregistré.";
    } else return { error: "Action inconnue." };
  } catch (e) {
    unstable_rethrow(e);
    return errorState(e);
  }
  revalidatePath("/ristournes");
  redirect(`${target}?ok=${encodeURIComponent(msg)}`);
}
