import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { actionCtx, audit, type Ctx } from "@/lib/auth";
import { readSession } from "@/lib/session";
import { getCountry } from "@/lib/countries";
import { nextCustomerCode, normalizePhone } from "@/lib/catalog";
import { workDate } from "@/lib/services/dashboard";
import { deliverStop, versionOf } from "@/lib/services/deliveries";
import { RuleError } from "@/lib/services/ledger";
import { NeedsConfirm } from "@/lib/services/sales";
import type { DriverData, SyncResult } from "@/lib/driver";

export const dynamic = "force-dynamic";
const n = (v: unknown) => (v == null ? 0 : Number(v));
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

async function driver(): Promise<Ctx | NextResponse> {
  if (!(await readSession())) return fail(401, "Connectez-vous.");
  try {
    return await actionCtx("deliveries.drive");
  } catch (e) {
    return fail(403, e instanceof Error ? e.message : "Accès refusé.");
  }
}

/** RG-MOB-03 : uniquement la tournée du livreur connecté (celle du jour ou restée ouverte). */
export async function GET() {
  const ctx = await driver();
  if (ctx instanceof NextResponse) return ctx;
  const today = workDate();
  const [company, tour, types] = await Promise.all([
    ctx.db.company.findFirst(),
    ctx.db.tour.findFirst({ where: { driverId: ctx.s.uid, status: { in: ["loaded", "in_progress", "done"] }, date: { lte: today } }, include: { stops: { orderBy: { position: "asc" } } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
    ctx.db.customerType.findMany({ select: { id: true, name: true } }),
  ]);
  let data: DriverData["tour"] = null;
  if (tour) {
    const [sales, vehicle, articles, packagings] = await Promise.all([
      ctx.db.sale.findMany({ where: { id: { in: tour.stops.map((s) => s.saleId) } }, include: { customer: { include: { packagingBalances: true } }, lines: true } }),
      ctx.db.vehicle.findFirst({ where: { id: tour.vehicleId } }),
      ctx.db.article.findMany({ include: { packaging: true } }),
      ctx.db.packaging.findMany({ where: { returnable: true } }),
    ]);
    data = {
      id: tour.id, number: tour.number, status: tour.status, vehicle: vehicle?.plate ?? "",
      stops: tour.stops.flatMap((s) => {
        const sale = sales.find((x) => x.id === s.saleId);
        if (!sale) return [];
        const c = sale.customer;
        // Vides à proposer : ceux que le client doit déjà, plus ceux des articles commandés.
        const ids = new Set(c.packagingBalances.filter((b) => n(b.quantity) > 0).map((b) => b.packagingId));
        for (const l of sale.lines) {
          const p = articles.find((a) => a.id === l.articleId)?.packaging;
          if (p?.returnable) ids.add(p.id);
        }
        return [{
          id: s.id, position: s.position, status: s.status, version: versionOf(sale), reason: s.reason,
          customer: { name: c.name, phone: c.phone, district: c.district, latitude: c.latitude == null ? null : n(c.latitude), longitude: c.longitude == null ? null : n(c.longitude), creditLimit: n(c.creditLimit) },
          lines: sale.lines.map((l) => ({ articleId: l.articleId, name: articles.find((a) => a.id === l.articleId)?.name ?? "Article", quantity: n(l.quantity) })),
          empties: packagings.filter((p) => ids.has(p.id)).map((p) => ({ packagingId: p.id, name: p.name, expected: n(c.packagingBalances.find((b) => b.packagingId === p.id)?.quantity) })),
          total: n(sale.totalDue), collected: n(s.collected),
        }];
      }),
    };
  }
  const body: DriverData = { driver: ctx.s.name, company: company?.shortName ?? company?.legalName ?? "", currency: company?.currency ?? "XAF", date: today.toISOString().slice(0, 10), tour: data, customerTypes: types, fetchedAt: new Date().toISOString() };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}

const qty = z.number().finite().min(0);
const item = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("delivery"), stopId: z.string(), clientRef: z.string().min(8).max(60), version: z.string(),
    delivered: z.array(z.object({ articleId: z.string(), qty })), empties: z.array(z.object({ packagingId: z.string(), qty })),
    absent: z.boolean(), reason: z.string().max(200).nullable(), collected: qty, payMode: z.enum(["cash", "mobile_money", "cheque"]).nullable(), payRef: z.string().max(60).nullable(),
    signature: z.string().max(400_000).regex(/^data:image\/png;base64,/).nullable(), at: z.string(),
  }),
  z.object({
    kind: z.literal("customer"), clientRef: z.string().min(8).max(60), name: z.string().trim().min(2).max(120), phone: z.string().trim().min(6).max(30), district: z.string().max(80).nullable(),
    customerTypeId: z.string(), latitude: z.number().min(-90).max(90).nullable(), longitude: z.number().min(-180).max(180).nullable(),
  }),
]);

/** Synchronisation : chaque élément est traité seul, un échec n'empêche pas les suivants. */
export async function POST(req: Request) {
  const ctx = await driver();
  if (ctx instanceof NextResponse) return ctx;
  const body = z.object({ items: z.array(z.unknown()).max(100) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(400, "Envoi illisible.");
  const results: SyncResult[] = [];
  for (const raw of body.data.items) {
    const p = item.safeParse(raw);
    const clientRef = String((raw as { clientRef?: unknown })?.clientRef ?? "");
    if (!p.success) {
      results.push({ clientRef, ok: false, message: "Saisie incomplète ou invalide." });
      continue;
    }
    const d = p.data;
    try {
      if (d.kind === "delivery") {
        const own = await ctx.db.tourStop.findFirst({ where: { id: d.stopId, tour: { driverId: ctx.s.uid } } });
        if (!own) {
          results.push({ clientRef, ok: false, message: "Cet arrêt n'est pas dans votre tournée." });
          continue;
        }
        const r = await prisma.$transaction((tx) => deliverStop(tx, ctx.s.tid, ctx.s.uid, { ...d, at: new Date(d.at) }), { timeout: 30_000 });
        await audit(ctx, "deliver", "TourStop", d.stopId, undefined, { status: r.status });
        results.push({ clientRef, ok: true, message: r.conflict });
      } else {
        const company = await ctx.db.company.findFirst();
        const phone = normalizePhone(d.phone, getCountry(company?.countryCode ?? "CG").phonePrefix);
        if ("error" in phone) {
          results.push({ clientRef, ok: false, message: phone.error });
          continue;
        }
        if (!(await ctx.db.customerType.findFirst({ where: { id: d.customerTypeId } }))) {
          results.push({ clientRef, ok: false, message: "Type de client introuvable." });
          continue;
        }
        // Renvoi du même client : rien à créer.
        if (!(await ctx.db.customer.findFirst({ where: { name: d.name, phone: phone.value } }))) {
          const last = await ctx.db.customer.findFirst({ where: { code: { startsWith: "CLI-" } }, orderBy: { code: "desc" }, select: { code: true } });
          // Comme tout client créé sur le terrain, il attend la validation du gérant.
          const c = await ctx.db.customer.create({ data: { tenantId: ctx.s.tid, code: nextCustomerCode(last?.code ?? null), name: d.name, phone: phone.value, district: d.district, customerTypeId: d.customerTypeId, latitude: d.latitude, longitude: d.longitude, salesRepId: ctx.s.uid, status: "PENDING" } });
          await audit(ctx, "create", "Customer", c.id, undefined, { name: d.name });
        }
        results.push({ clientRef, ok: true });
      }
    } catch (e) {
      const message = e instanceof NeedsConfirm ? e.warnings.join(" ") : e instanceof RuleError ? e.message : null;
      if (!message) console.error(e);
      results.push({ clientRef, ok: false, message: message ?? "Le dépôt n'a pas pu enregistrer cet élément. Réessayez." });
    }
  }
  return NextResponse.json({ results });
}
