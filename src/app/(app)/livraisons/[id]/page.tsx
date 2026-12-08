import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/flows";
import { STOP_STATUS, TOUR_STATUS, type Qty } from "@/lib/deliveries";
import { scope } from "@/lib/services/scope";
import DocAction from "@/components/ui/DocAction";
import { Flash, PageHeader, Pill, type SP } from "@/components/ui/list";
import { tourAction } from "../actions";
import { CloseTourForm, TourForm } from "../Forms";
import { tourOptions } from "../data";

export const metadata: Metadata = { title: "Tournée" };

export default async function TourPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx("deliveries");
  const tour = await ctx.db.tour.findFirst({ where: { id, ...(ctx.s.role === "DRIVER" && { driverId: ctx.s.uid }) }, include: { stops: { orderBy: { position: "asc" } } } });
  if (!tour) notFound();
  const sc = await scope(ctx);
  const [sales, vehicle, driver, articles] = await Promise.all([
    ctx.db.sale.findMany({ where: { id: { in: tour.stops.map((s) => s.saleId) } }, include: { customer: true, lines: true } }),
    ctx.db.vehicle.findFirst({ where: { id: tour.vehicleId } }),
    ctx.db.user.findFirst({ where: { id: tour.driverId }, select: { name: true } }),
    ctx.db.article.findMany({ select: { id: true, name: true } }),
  ]);
  const m = (v: unknown) => formatMoney(Number(v), sc.currency);
  const name = (aid: string) => articles.find((a) => a.id === aid)?.name ?? "—";
  const manage = ctx.has("deliveries.manage");
  const editable = tour.status === "planned" && manage;
  const options = editable ? await tourOptions(ctx, tour.id) : null;

  return (
    <>
      <PageHeader title={tour.number} parent={{ label: "Tournées", href: "/livraisons" }}
        sub={<span className="flex flex-wrap items-center gap-2"><Pill tone={tour.status === "closed" ? "success" : "info"}>{TOUR_STATUS[tour.status]}</Pill> {formatDate(tour.date)}, {vehicle?.plate}, {driver?.name}{tour.helper ? ` et ${tour.helper}` : ""}</span>}
        actions={<>
          <Link href={`/impression/tournee/${tour.id}`} target="_blank" className="btn btn-secondary">Feuille de route</Link>
          {editable && <DocAction action={tourAction} hidden={{ id, op: "load" }} label="Charger le camion" tone="primary" confirm="Charger le camion ? Les casiers quittent le stock du dépôt." />}
          {editable && <DocAction action={tourAction} hidden={{ id, op: "delete" }} label="Supprimer" confirm="Supprimer cette tournée ?" />}
          {tour.status === "loaded" && manage && <DocAction action={tourAction} hidden={{ id, op: "start" }} label="Départ de la tournée" tone="primary" confirm="Confirmer le départ ?" />}
        </>} />
      <Flash sp={sp} />
      {options ? (
        <TourForm o={options} today={options.today} initial={{ id: tour.id, depotId: tour.depotId, date: tour.date.toISOString().slice(0, 10), vehicleId: tour.vehicleId, driverId: tour.driverId, helper: tour.helper ?? "", note: tour.note ?? "", saleIds: tour.stops.map((s) => s.saleId) }} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <ol className="space-y-3">
            {tour.stops.map((s) => {
              const sale = sales.find((x) => x.id === s.saleId);
              const delivered = (s.delivered ?? []) as unknown as Qty[];
              return (
                <li key={s.id} className="panel p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{s.position}. {sale?.customer.name} <Link href={`/ventes/${s.saleId}`} className="ml-1 text-[0.84rem] text-brand hover:underline">{sale?.number ?? "commande"}</Link></p>
                    <Pill tone={s.status === "delivered" ? "success" : s.status === "pending" ? "info" : s.status === "partial" ? "warning" : "danger"}>{STOP_STATUS[s.status]}</Pill>
                  </div>
                  <p className="mt-1 text-[0.9rem] text-ink-2">{(delivered.length && s.status !== "conflict" ? delivered.map((l) => `${formatQty(l.qty)} ${name(l.articleId)}`) : sale?.lines.map((l) => `${formatQty(l.quantity)} ${name(l.articleId)}`) ?? []).join(", ")}</p>
                  {(Number(s.collected) > 0 || s.reason) && <p className="mt-1 text-[0.86rem] text-ink-3">{Number(s.collected) > 0 && `Encaissé ${m(s.collected)} (${PAYMENT_MODES[s.payMode ?? ""] ?? s.payMode}). `}{s.reason}</p>}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {s.signature?.startsWith("data:image/") && <img src={s.signature} alt="Signature du client" className="mt-2 h-16 rounded border border-line bg-white" />}
                </li>
              );
            })}
          </ol>
          <aside className="space-y-4">
            {tour.status === "done" && ctx.has("deliveries.close") && <CloseTourForm id={id} currency={sc.currency} stops={tour.stops.map((s) => ({ collected: Number(s.collected), payMode: s.payMode }))} />}
            {tour.status === "closed" && <div className="panel p-5 text-[0.9rem]">Espèces remises : <b className="num">{m(tour.cashHanded)}</b>{tour.gapNote && <p className="mt-1 text-danger">Écart : {tour.gapNote}</p>}</div>}
            {["loaded", "in_progress"].includes(tour.status) && <p className="panel p-5 text-[0.9rem] text-ink-2">Le livreur confirme ses arrêts depuis l&apos;application livreur. La clôture devient possible quand tous les arrêts sont traités.</p>}
          </aside>
        </div>
      )}
    </>
  );
}
