import Link from "next/link";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { STATUSES } from "@/lib/rebates";
import { scope } from "@/lib/services/scope";
import { Filters, Flash, PageHeader, Pill, one, type SP, type Tone } from "@/components/ui/list";
import TableExport from "@/components/ui/TableExport";
import { CalculateForm } from "./Forms";

export const TONE: Record<string, Tone> = { calculated: "info", validated: "warning", partially_settled: "warning", settled: "success", cancelled: "danger" };

/** Relevés à recevoir (par brasseur) ou à reverser (par client). Le commercial ne voit que ses clients. */
export async function StatementList({ sp, direction }: { sp: SP; direction: "received" | "granted" }) {
  const ctx = await pageCtx("rebates");
  const sc = await scope(ctx);
  const granted = direction === "granted";
  const title = granted ? "Relevés à reverser" : "Relevés à recevoir";
  if (!sc.company?.rebatesEnabled) return <PageHeader title={title} parent={{ label: "Ristournes" }} sub="Le module ristournes est désactivé (Paramètres › Emballages et ristournes)." />;
  const st = one(sp, "statut");
  const own = ctx.has("customers.own");
  const mine = own ? (await ctx.db.customer.findMany({ where: { salesRepId: ctx.s.uid }, select: { id: true } })).map((c) => c.id) : null;
  if (own && !granted) return <PageHeader title={title} parent={{ label: "Ristournes" }} sub="Votre profil donne accès aux seules ristournes de vos clients." />;
  const rows = await ctx.db.rebateStatement.findMany({ where: { direction, ...(st ? { status: st } : {}), ...(mine && { partyId: { in: mine } }) }, orderBy: [{ periodStart: "desc" }, { amount: "desc" }], take: 500 });
  const partyIds = [...new Set(rows.map((r) => r.partyId))];
  const parties = granted
    ? await ctx.db.customer.findMany({ where: { id: { in: partyIds } }, select: { id: true, name: true } })
    : await ctx.db.supplier.findMany({ where: { id: { in: partyIds } }, select: { id: true, name: true } });
  const rules = await ctx.db.rebateRule.findMany({ select: { id: true, name: true } });
  const live = rows.filter((r) => r.status !== "cancelled");
  const amount = live.reduce((s, r) => s + Number(r.amount), 0), settled = live.reduce((s, r) => s + Number(r.settled), 0);
  const m = (v: number) => formatMoney(v, sc.currency);
  return (
    <>
      <PageHeader title={title} parent={{ label: "Ristournes" }} sub={`${m(amount)} ${granted ? "calculés, dont" : "attendus, dont"} ${m(settled)} ${granted ? "réglés" : "reçus"}`} />
      <Flash sp={sp} />
      {ctx.has("rebates.manage") && <CalculateForm direction={direction} month={sc.today.toISOString().slice(0, 7)} />}
      <Filters sp={sp} selects={[{ name: "statut", label: "Statut", options: Object.entries(STATUSES).map(([value, label]) => ({ value, label })) }]} />
      <div className="panel overflow-x-auto">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3">
            <th className="px-5 py-2.5 font-medium">{granted ? "Client" : "Brasseur"}</th><th className="px-3 font-medium">Règle</th><th className="px-3 font-medium">Période</th><th className="px-3 text-right font-medium">Volume</th><th className="px-3 text-right font-medium">{granted ? "Montant" : "Attendu"}</th><th className="px-3 text-right font-medium">{granted ? "Réglé" : "Reçu"}</th><th className="px-3 text-right font-medium">{granted ? "Reste" : "Écart"}</th><th className="px-5 font-medium">Statut</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => { const rest = Number(r.amount) - Number(r.settled); return (
              <tr key={r.id} className={`border-b border-line last:border-0 hover:bg-layer-2/60 ${r.status === "cancelled" ? "text-ink-3" : ""}`}>
                <td className="px-5 py-2.5"><Link href={`/ristournes/${r.id}`} className="font-medium hover:text-brand">{parties.find((p) => p.id === r.partyId)?.name ?? "—"}</Link></td>
                <td className="px-3 text-ink-2">{rules.find((x) => x.id === r.ruleId)?.name ?? "—"}</td>
                <td className="num px-3 whitespace-nowrap">{formatDate(r.periodStart)} – {formatDate(r.periodEnd)}</td>
                <td className="num px-3 text-right">{formatQty(r.volume)}</td>
                <td className="num px-3 text-right font-medium">{m(Number(r.amount))}</td>
                <td className="num px-3 text-right">{m(Number(r.settled))}</td>
                <td className="num px-3 text-right">{r.status === "cancelled" || rest === 0 ? "—" : m(rest)}</td>
                <td className="px-5"><Pill tone={TONE[r.status]}>{STATUSES[r.status] ?? r.status}</Pill>{r.needsRecalc && <span className="ml-2 text-[0.82rem] font-medium text-danger">à recalculer</span>}</td>
              </tr>); })}
            {rows.length === 0 && <tr><td colSpan={8} className="px-5 py-10 text-center text-ink-3">Aucun relevé. Choisissez un mois puis « Calculer les ristournes ».</td></tr>}
          </tbody>
        </table>
        <div className="flex justify-end border-t border-line px-5 py-2"><TableExport name={granted ? "ristournes-a-reverser" : "ristournes-a-recevoir"} /></div>
      </div>
    </>
  );
}
