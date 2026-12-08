import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import PrintBar from "../../Print";
import { printCtx } from "../../data";

export const metadata: Metadata = { title: "Feuille de route" };

/** Feuille de route A4 paysage (§ 7.10.3). */
export default async function PrintTour({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await pageCtx("deliveries");
  const { db, company } = await printCtx();
  const tour = await db.tour.findFirst({ where: { id, ...(ctx.s.role === "DRIVER" && { driverId: ctx.s.uid }) }, include: { stops: { orderBy: { position: "asc" } } } });
  if (!tour) notFound();
  const [sales, vehicle, driver, articles, packagings] = await Promise.all([
    db.sale.findMany({ where: { id: { in: tour.stops.map((s) => s.saleId) } }, include: { customer: { include: { packagingBalances: true } }, lines: true } }),
    db.vehicle.findFirst({ where: { id: tour.vehicleId } }),
    db.user.findFirst({ where: { id: tour.driverId }, select: { name: true } }),
    db.article.findMany({ select: { id: true, name: true } }),
    db.packaging.findMany({ select: { id: true, name: true } }),
  ]);
  const m = (v: number) => formatMoney(v, company.currency);
  const rows = tour.stops.map((s) => {
    const sale = sales.find((x) => x.id === s.saleId)!;
    const empties = sale.customer.packagingBalances.filter((b) => Number(b.quantity) > 0);
    return {
      s, sale, empties, total: Number(sale.totalDue),
      cases: sale.lines.reduce((a, l) => a + Number(l.quantity), 0),
      expected: empties.reduce((a, b) => a + Number(b.quantity), 0),
    };
  });
  const sum = (k: "total" | "cases" | "expected") => rows.reduce((a, r) => a + r[k], 0);
  return (
    <main className="mx-auto max-w-[297mm] bg-white p-6 text-[12px] text-[#111]">
      <style>{`@page { size: A4 landscape; margin: 10mm; }`}</style>
      <PrintBar auto={false} back={`/livraisons/${tour.id}`} />
      <div className="flex justify-between"><b className="text-base">{company.legalName}</b><b className="text-base">Feuille de route {tour.number}</b></div>
      <p>{formatDate(tour.date)}, véhicule {vehicle?.plate}, livreur {driver?.name}{tour.helper ? `, aide ${tour.helper}` : ""}</p>
      <table className="mt-3 w-full border-collapse [&_td]:border [&_td]:border-[#999] [&_td]:p-1.5 [&_td]:align-top [&_th]:border [&_th]:border-[#999] [&_th]:p-1.5 [&_th]:text-left">
        <thead><tr><th>N°</th><th>Client</th><th>Quartier, téléphone</th><th>Articles</th><th>À encaisser</th><th>Crédit autorisé</th><th>Vides attendus</th><th className="w-[40mm]">Signature</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.s.id} className="break-inside-avoid">
            <td>{r.s.position}</td><td><b>{r.sale.customer.name}</b></td><td>{r.sale.customer.district ?? ""}<br />{r.sale.customer.phone}</td>
            <td>{r.sale.lines.map((l) => <div key={l.id}>{formatQty(l.quantity)} × {articles.find((a) => a.id === l.articleId)?.name}</div>)}</td>
            <td className="tabular-nums">{m(r.total)}</td><td className="tabular-nums">{m(Number(r.sale.customer.creditLimit))}</td>
            <td>{r.empties.map((b) => <div key={b.id}>{formatQty(b.quantity)} {packagings.find((p) => p.id === b.packagingId)?.name}</div>)}</td>
            <td />
          </tr>))}</tbody>
        <tfoot><tr><td colSpan={3}><b>Totaux : {rows.length} arrêt{rows.length > 1 ? "s" : ""}</b></td><td><b>{formatQty(sum("cases"))} casiers</b></td><td><b>{m(sum("total"))}</b></td><td /><td><b>{formatQty(sum("expected"))}</b></td><td /></tr></tfoot>
      </table>
    </main>
  );
}
