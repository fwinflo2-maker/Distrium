import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatQty } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { Filters, PageHeader, dateWhere, one, type SP } from "@/components/ui/list";
import TableExport from "@/components/ui/TableExport";

export const metadata: Metadata = { title: "Vides rendus au brasseur" };

/** Vides rendus au fournisseur lors des réceptions validées, et solde dû par emballage. */
export default async function EmptiesReturnedPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("purchases");
  const sc = await scope(ctx, sp);
  const where: Prisma.PurchaseWhereInput = { ...sc.depotWhere, ...dateWhere(sp, sc.today), status: "VALIDATED", ...(one(sp, "fournisseur") && { supplierId: one(sp, "fournisseur") }) };
  const [rows, packs, suppliers, stocks] = await Promise.all([
    ctx.db.purchasePackaging.findMany({ where: { purchase: where, OR: [{ returnedEmpty: { gt: 0 } }, { receivedFull: { gt: 0 } }] }, include: { purchase: { include: { supplier: { select: { name: true } } } } }, orderBy: { purchase: { date: "desc" } }, take: 500 }),
    ctx.db.packaging.findMany({ select: { id: true, name: true } }),
    ctx.db.supplier.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    ctx.db.packagingStock.findMany({ where: sc.depotWhere }),
  ]);
  const pname = (id: string) => packs.find((p) => p.id === id)?.name ?? "—";
  const tot = new Map<string, { ret: number; full: number }>();
  for (const r of rows) { const t = tot.get(r.packagingId) ?? { ret: 0, full: 0 }; t.ret += Number(r.returnedEmpty); t.full += Number(r.receivedFull); tot.set(r.packagingId, t); }
  const owed = new Map<string, number>();
  for (const s of stocks) owed.set(s.packagingId, (owed.get(s.packagingId) ?? 0) + Number(s.owedToSupplier));
  return (
    <>
      <PageHeader title="Vides rendus au brasseur" parent={{ label: "Achats" }} />
      <Filters sp={sp} period selects={[
        ...(sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]),
        { name: "fournisseur", label: "Fournisseur", options: suppliers.map((s) => ({ value: s.id, label: s.name })) },
      ]} />
      <section className="kpi-grid mb-6">
        {[...new Set([...tot.keys(), ...owed.keys()])].map((id) => (
          <div key={id} className="panel p-4">
            <div className="text-[0.86rem] text-ink-2">{pname(id)}</div>
            <div className="figure num mt-1 text-[1.4rem] font-semibold">{formatQty(owed.get(id) ?? 0)}</div>
            <div className="text-[0.82rem] text-ink-3">dus au brasseur aujourd&apos;hui · {formatQty(tot.get(id)?.ret ?? 0)} rendus, {formatQty(tot.get(id)?.full ?? 0)} pleins reçus sur la période</div>
          </div>
        ))}
      </section>
      <div className="panel overflow-hidden">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">Date</th><th className="px-3 font-medium">Réception</th><th className="px-3 font-medium">Fournisseur</th><th className="px-3 font-medium">Emballage</th><th className="px-3 text-right font-medium">Vides rendus</th><th className="px-5 text-right font-medium">Pleins reçus</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="num px-5 py-2.5">{formatDate(r.purchase.date)}</td>
                <td className="px-3 font-mono text-[0.82rem]"><Link href={`/achats/${r.purchaseId}`} className="text-brand hover:underline">{r.purchase.number}</Link></td>
                <td className="px-3">{r.purchase.supplier.name}</td><td className="px-3">{pname(r.packagingId)}</td>
                <td className="num px-3 text-right">{formatQty(r.returnedEmpty)}</td><td className="num px-5 text-right">{formatQty(r.receivedFull)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="px-5 py-10 text-center text-ink-3">Aucun échange d&apos;emballages avec le brasseur sur cette période.</td></tr>}
          </tbody>
        </table>
        <div className="flex justify-end border-t border-line px-5 py-2"><TableExport name="vides-rendus" /></div>
      </div>
    </>
  );
}
