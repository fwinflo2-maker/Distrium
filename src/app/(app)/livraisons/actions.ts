"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { actionCtx, audit } from "@/lib/auth";
import { capacityWarning } from "@/lib/deliveries";
import { errorState, parseNumber, type FormState } from "@/lib/forms";
import { RuleError, type Tx } from "@/lib/services/ledger";
import { closeTour, deleteTour, loadTour, saveTour, startTour } from "@/lib/services/deliveries";
import { NeedsConfirm } from "@/lib/services/sales";

const vehicleSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Donnez un nom au véhicule."),
  plate: z.string().trim().toUpperCase().min(3, "Saisissez l'immatriculation."),
  capacity: z.coerce.number().int().min(0, "La capacité ne peut pas être négative."),
  driverId: z.string().optional(),
  active: z.string().optional(),
});

export async function saveVehicle(_: FormState, fd: FormData): Promise<FormState> {
  let id = "";
  try {
    const ctx = await actionCtx("deliveries.manage");
    const p = vehicleSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const d = p.data;
    const data = { name: d.name, plate: d.plate, capacity: d.capacity, driverId: d.driverId || null, active: d.active === "on" };
    if (await ctx.db.vehicle.findFirst({ where: { plate: d.plate, ...(d.id && { id: { not: d.id } }) } })) return { error: "Cette immatriculation existe déjà." };
    if (d.id) {
      const old = await ctx.db.vehicle.findFirst({ where: { id: d.id } });
      if (!old) return { error: "Véhicule introuvable." };
      await prisma.$transaction([
        prisma.vehicle.update({ where: { id: old.id }, data }),
        prisma.depot.update({ where: { id: old.stockDepotId }, data: { name: `Camion ${d.plate}` } }),
      ]);
      id = old.id;
    } else {
      id = (await prisma.$transaction(async (tx) => {
        const count = await tx.depot.count({ where: { tenantId: ctx.s.tid, isVehicle: true } });
        const stock = await tx.depot.create({ data: { tenantId: ctx.s.tid, code: `V${String(count + 1).padStart(2, "0")}`, name: `Camion ${d.plate}`, isVehicle: true } });
        return tx.vehicle.create({ data: { ...data, tenantId: ctx.s.tid, stockDepotId: stock.id } });
      })).id;
    }
    await audit(ctx, d.id ? "update" : "create", "Vehicle", id, undefined, data);
  } catch (e) {
    return errorState(e);
  }
  revalidatePath("/livraisons/vehicules");
  redirect("/livraisons/vehicules?ok=" + encodeURIComponent("Véhicule enregistré."));
}

const tourSchema = z.object({
  id: z.string().nullish(), depotId: z.string().min(1, "Choisissez le dépôt."), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  vehicleId: z.string().min(1, "Choisissez le véhicule."), driverId: z.string().min(1, "Choisissez le livreur."),
  helper: z.string().max(80).nullish(), note: z.string().max(300).nullish(), saleIds: z.array(z.string()).min(1, "Ajoutez au moins une commande."),
});

export async function submitTour(_: FormState, fd: FormData): Promise<FormState> {
  let id = "", message = "Tournée enregistrée.";
  try {
    const ctx = await actionCtx("deliveries.manage");
    const p = tourSchema.safeParse(JSON.parse(String(fd.get("payload") ?? "{}")));
    if (!p.success) return { error: p.error.issues[0].message };
    const d = p.data;
    id = await prisma.$transaction((tx) => saveTour(tx, ctx.s.tid, ctx.s.uid, d.id ?? null, { ...d, date: new Date(d.date + "T00:00:00Z") }));
    const [vehicle, lines] = await Promise.all([
      ctx.db.vehicle.findFirst({ where: { id: d.vehicleId } }),
      prisma.saleLine.aggregate({ where: { saleId: { in: d.saleIds }, sale: { tenantId: ctx.s.tid } }, _sum: { quantity: true } }),
    ]);
    const warning = capacityWarning(Number(lines._sum.quantity ?? 0), vehicle?.capacity ?? 0);
    if (warning) message += ` Attention : ${warning}`;
    await audit(ctx, d.id ? "update" : "create", "Tour", id, undefined, d);
  } catch (e) {
    return errorState(e);
  }
  revalidatePath("/livraisons");
  redirect(`/livraisons/${id}?ok=${encodeURIComponent(message)}`);
}

export async function tourAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("id") ?? ""), op = String(fd.get("op") ?? "");
  let to = `/livraisons/${id}`, message = "";
  try {
    const ctx = await actionCtx(op === "close" ? "deliveries.close" : "deliveries.manage");
    const run = <T,>(fn: (tx: Tx) => Promise<T>) => prisma.$transaction(fn, { timeout: 30_000 });
    if (op === "load") { await run((tx) => loadTour(tx, ctx.s.tid, ctx.s.uid, id)); message = "Camion chargé : le stock est passé sur le véhicule."; }
    else if (op === "start") { await run((tx) => startTour(tx, ctx.s.tid, id)); message = "Tournée partie."; }
    else if (op === "delete") { await run((tx) => deleteTour(tx, ctx.s.tid, id)); to = "/livraisons"; message = "Tournée supprimée."; }
    else if (op === "close") {
      const handed = parseNumber(String(fd.get("handed") ?? "")) ?? 0;
      if (handed < 0) return { error: "Le montant remis ne peut pas être négatif." };
      const cash = await run((tx) => closeTour(tx, ctx.s.tid, ctx.s.uid, id, handed, String(fd.get("gapNote") ?? "").trim() || null));
      message = cash.gap ? `Tournée clôturée avec un écart de ${cash.gap}.` : "Tournée clôturée : la caisse est juste.";
    } else return { error: "Action inconnue." };
    await audit(ctx, op, "Tour", id);
  } catch (e) {
    if (e instanceof NeedsConfirm) return { error: e.warnings.join(" ") };
    if (e instanceof RuleError) return { error: e.message };
    return errorState(e);
  }
  revalidatePath("/livraisons");
  redirect(`${to}?ok=${encodeURIComponent(message)}`);
}
