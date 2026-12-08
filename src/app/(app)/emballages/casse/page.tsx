import type { Metadata } from "next";
import Link from "next/link";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { BREAKAGE_CAUSES } from "@/lib/flows";
import { scope } from "@/lib/services/scope";
import { Filters, Flash, PageHeader, dateWhere, type SP } from "@/components/ui/list";
import DocAction from "@/components/ui/DocAction";
import TableExport from "@/components/ui/TableExport";
import BreakageForm from "../BreakageForm";
import { breakageAction } from "../actions";

export const metadata: Metadata = { title: "Casse d'emballages" };

export default async function BreakagePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("packaging");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home ?? "";
  const [rows, packs, stocks] = await Promise.all([
    ctx.db.packagingBreakage.findMany({ where: { ...sc.depotWhere, ...dateWhere(sp, sc.today) }, orderBy: { createdAt: "desc" }, take: 300 }),
    ctx.db.packaging.findMany({ where: { returnable: true }, orderBy: { name: "asc" } }),
    ctx.db.packagingStock.findMany({ where: { depotId } }),
  ]);
  const customers = await ctx.db.customer.findMany({ where: { id: { in: rows.map((r) => r.customerId).filter(Boolean) as string[] } }, select: { id: true, name: true } });
  const pname = (id: string) => packs.find((p) => p.id === id)?.name ?? "—";
  const canManage = ctx.has("packaging.manage");
  return (
    <>
      <PageHeader title="Casse d'emballages" parent={{ label: "Emballages" }} />
      <Flash sp={sp} />
      {canManage && depotId && (
        <section className="panel mb-6 p-5">
          <h2 className="mb-3 font-semibold">Constater une casse au dépôt <span className="font-normal text-ink-3">· {sc.depotName(depotId)}</span></h2>
          <BreakageForm depotId={depotId} packagings={packs.map((p) => ({ id: p.id, name: p.name, empties: Number(stocks.find((s) => s.packagingId === p.id)?.empties ?? 0) }))} />
          <p className="mt-3 text-[0.84rem] text-ink-3">La casse rendue par un client se saisit dans le retour de vides.</p>
        </section>
      )}
      <Filters sp={sp} period selects={sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]} />
      <div className="panel overflow-hidden">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">Date</th><th className="px-3 font-medium">Emballage</th><th className="px-3 text-right font-medium">Quantité</th><th className="px-3 font-medium">Cause</th><th className="px-3 font-medium">Client</th><th className="px-3 text-right font-medium">Retenue</th><th className="px-5" /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="num px-5 py-2.5">{formatDate(r.date)}</td><td className="px-3">{pname(r.packagingId)}</td><td className="num px-3 text-right">{formatQty(r.quantity)}</td>
                <td className="px-3">{BREAKAGE_CAUSES[r.cause] ?? r.cause}</td>
                <td className="px-3">{r.customerId ? <Link className="text-brand hover:underline" href={`/emballages/retour/${r.sourceId}`}>{customers.find((c) => c.id === r.customerId)?.name}</Link> : <span className="text-ink-3">—</span>}</td>
                <td className="num px-3 text-right">{Number(r.amount) ? formatMoney(r.amount, sc.currency) : "—"}</td>
                <td className="px-5 text-right">{canManage && r.sourceType !== "PackagingReturn" && <DocAction action={breakageAction} hidden={{ op: "delete", id: r.id }} label="Supprimer" tone="ghost" confirm="Supprimer cette casse ? Les vides reviennent au stock." />}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="px-5 py-10 text-center text-ink-3">Aucune casse sur cette période.</td></tr>}
          </tbody>
          {rows.length > 0 && <tfoot><tr className="border-t border-line bg-layer-2/60 font-semibold"><td className="px-5 py-2.5" colSpan={2}>Total</td><td className="num px-3 text-right">{formatQty(rows.reduce((s, r) => s + Number(r.quantity), 0))}</td><td colSpan={4} /></tr></tfoot>}
        </table>
        <div className="flex justify-end border-t border-line px-5 py-2"><TableExport name="casse-emballages" /></div>
      </div>
    </>
  );
}
