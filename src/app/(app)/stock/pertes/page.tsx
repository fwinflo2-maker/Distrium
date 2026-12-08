import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { LOSS_REASONS } from "@/lib/flows";
import { scope } from "@/lib/services/scope";
import { DocStatus, Filters, Flash, PageHeader, dateWhere, one, type SP } from "@/components/ui/list";
import DocAction from "@/components/ui/DocAction";
import TableExport from "@/components/ui/TableExport";
import { LossForm } from "../StockForms";
import { lossAction } from "../actions";

export const metadata: Metadata = { title: "Pertes" };

export default async function LossesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("stock");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home ?? "";
  const st = one(sp, "statut");
  const [rows, articles] = await Promise.all([
    ctx.db.loss.findMany({ where: { ...sc.depotWhere, ...dateWhere(sp, sc.today), ...(["DRAFT", "VALIDATED", "CANCELLED"].includes(st) && { status: st as "DRAFT" }), ...(one(sp, "motif") && { reason: one(sp, "motif") }) }, orderBy: { createdAt: "desc" }, take: 300 }),
    ctx.db.article.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, code: true, stocks: { where: { depotId } } } }),
  ]);
  const users = await ctx.db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.createdById))] } }, select: { id: true, name: true } });
  const live = rows.filter((r) => r.status !== "CANCELLED");
  const value = live.reduce((s, r) => s + Number(r.quantity) * Number(r.unitCost), 0);
  const canValidate = ctx.has("stock.validate");
  return (
    <>
      <PageHeader title="Pertes" parent={{ label: "Stock" }} sub={`Valeur des pertes sur la période : ${formatMoney(value, sc.currency)}`} />
      <Flash sp={sp} />
      {ctx.has("stock.adjust") && depotId && (
        <section className="panel mb-6 p-5">
          <h2 className="mb-3 font-semibold">Déclarer une perte <span className="font-normal text-ink-3">· {sc.depotName(depotId)}</span></h2>
          <LossForm depotId={depotId} reasons={LOSS_REASONS} articles={articles.map((a) => ({ id: a.id, name: a.name, stock: Number(a.stocks[0]?.quantity ?? 0) }))} />
          {!canValidate && <p className="mt-3 text-[0.84rem] text-ink-3">La perte sortira du stock après validation par le gérant.</p>}
        </section>
      )}
      <Filters sp={sp} period selects={[
        ...(sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]),
        { name: "statut", label: "Statut", options: [{ value: "DRAFT", label: "À valider" }, { value: "VALIDATED", label: "Validées" }, { value: "CANCELLED", label: "Annulées" }] },
        { name: "motif", label: "Motif", options: Object.entries(LOSS_REASONS).map(([value, label]) => ({ value, label })) },
      ]} />
      <div className="panel overflow-x-auto">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">N°</th><th className="px-3 font-medium">Date</th><th className="px-3 font-medium">Article</th><th className="px-3 text-right font-medium">Quantité</th><th className="px-3 font-medium">Motif</th><th className="px-3 text-right font-medium">Valeur</th><th className="px-3 font-medium">Saisie par</th><th className="px-3 font-medium">Statut</th><th className="px-5" /></tr></thead>
          <tbody>
            {rows.map((r) => { const a = articles.find((x) => x.id === r.articleId); return (
              <tr key={r.id} className={`border-b border-line align-top last:border-0 ${r.status === "CANCELLED" ? "text-ink-3" : ""}`}>
                <td className="px-5 py-2.5 font-mono text-[0.82rem]">{r.number ?? "—"}</td><td className="num px-3 py-2.5">{formatDate(r.date)}</td>
                <td className="px-3 py-2.5">{a?.name ?? "—"}{r.note && <div className="text-[0.82rem] text-ink-3">{r.note}</div>}{r.cancelReason && <div className="text-[0.82rem]">Annulée : {r.cancelReason}</div>}</td>
                <td className="num px-3 py-2.5 text-right">{formatQty(r.quantity)}</td><td className="px-3 py-2.5">{LOSS_REASONS[r.reason] ?? r.reason}</td>
                <td className="num px-3 py-2.5 text-right">{formatMoney(Number(r.quantity) * Number(r.unitCost), sc.currency)}</td>
                <td className="px-3 py-2.5">{users.find((u) => u.id === r.createdById)?.name}</td>
                <td className="px-3 py-2.5"><DocStatus status={r.status} /></td>
                <td className="px-5 py-1.5"><div className="flex flex-wrap justify-end gap-2">
                  {canValidate && r.status === "DRAFT" && <DocAction action={lossAction} hidden={{ op: "validate", id: r.id }} label="Valider" tone="primary" confirm="Valider la perte ? Le stock sera diminué." />}
                  {canValidate && r.status !== "CANCELLED" && <DocAction action={lossAction} hidden={{ op: "cancel", id: r.id }} label="Annuler" tone="ghost" reason="Motif" />}
                </div></td>
              </tr>); })}
            {rows.length === 0 && <tr><td colSpan={9} className="px-5 py-10 text-center text-ink-3">Aucune perte sur cette période.</td></tr>}
          </tbody>
        </table>
        <div className="flex justify-end border-t border-line px-5 py-2"><TableExport name="pertes" /></div>
      </div>
    </>
  );
}
