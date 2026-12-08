import type { Metadata } from "next";
import Link from "next/link";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { Filters, PageHeader, one, type SP } from "@/components/ui/list";
import TableExport from "@/components/ui/TableExport";

export const metadata: Metadata = { title: "Soldes d'emballages par client" };

/** Emballages détenus par chaque client (§ 7.4.2), avec alerte au-delà du délai de retour paramétré. */
export default async function PackagingBalancesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("packaging");
  const sc = await scope(ctx, sp);
  const q = one(sp, "q"), late = one(sp, "retard") === "1";
  const days = sc.cfg.packaging.unreturnedAlertDays;
  const limit = new Date(Date.now() - days * 86400_000);
  const [balances, packs] = await Promise.all([
    ctx.db.customerPackagingBalance.findMany({ where: { quantity: { gt: 0 }, ...(q && { customer: { OR: [{ name: { contains: q } }, { code: { contains: q } }] } }) }, include: { customer: { select: { id: true, name: true, code: true, phone: true } } } }),
    ctx.db.packaging.findMany({ where: { returnable: true }, orderBy: { name: "asc" } }),
  ]);
  const used = packs.filter((p) => balances.some((b) => b.packagingId === p.id));
  type Row = { id: string; name: string; code: string; phone: string | null; q: Record<string, number>; last: Date | null };
  const rows = new Map<string, Row>();
  for (const b of balances) {
    const r = rows.get(b.customerId) ?? { id: b.customer.id, name: b.customer.name, code: b.customer.code, phone: b.customer.phone, q: {}, last: null };
    r.q[b.packagingId] = Number(b.quantity);
    if (b.lastMoveAt && (!r.last || b.lastMoveAt > r.last)) r.last = b.lastMoveAt;
    rows.set(b.customerId, r);
  }
  const list = [...rows.values()].filter((r) => !late || (r.last && r.last < limit)).sort((a, b) => a.name.localeCompare(b.name));
  const value = (r: Row) => used.reduce((s, p) => s + (r.q[p.id] ?? 0) * Number(p.depositPrice), 0);
  return (
    <>
      <PageHeader title="Soldes d'emballages par client" parent={{ label: "Emballages" }} />
      <Filters sp={sp} placeholder="Client ou code client" selects={[{ name: "retard", label: "Ancienneté", options: [{ value: "1", label: `Sans mouvement depuis ${days} jours` }] }]} />
      <div className="panel overflow-x-auto">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">Client</th>{used.map((p) => <th key={p.id} className="px-3 text-right font-medium">{p.name}</th>)}<th className="px-3 text-right font-medium">Valeur consignée</th><th className="px-5 font-medium">Dernier mouvement</th></tr></thead>
          <tbody>
            {list.map((r) => { const old = r.last && r.last < limit; return (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="px-5 py-2.5"><Link href={`/clients/${r.id}`} className="font-medium hover:text-brand">{r.name}</Link> <span className="text-ink-3">{r.code}</span></td>
                {used.map((p) => <td key={p.id} className="num px-3 text-right">{r.q[p.id] ? formatQty(r.q[p.id]) : <span className="text-ink-3">—</span>}</td>)}
                <td className="num px-3 text-right">{formatMoney(value(r), sc.currency)}</td>
                <td className={`num px-5 ${old ? "font-medium text-danger" : "text-ink-2"}`}>{r.last ? formatDate(r.last) : "—"}{ctx.has("packaging.return") && <Link href={`/emballages/retour?client=${r.id}`} className="ml-3 text-[0.84rem] font-normal text-brand hover:underline">Retour</Link>}</td>
              </tr>); })}
            {list.length === 0 && <tr><td colSpan={used.length + 3} className="px-5 py-10 text-center text-ink-3">Aucun client ne détient d&apos;emballages.</td></tr>}
          </tbody>
          {list.length > 0 && <tfoot><tr className="border-t border-line bg-layer-2/60 font-semibold"><td className="px-5 py-2.5">Total · {list.length} clients</td>{used.map((p) => <td key={p.id} className="num px-3 text-right">{formatQty(list.reduce((s, r) => s + (r.q[p.id] ?? 0), 0))}</td>)}<td className="num px-3 text-right">{formatMoney(list.reduce((s, r) => s + value(r), 0), sc.currency)}</td><td /></tr></tfoot>}
        </table>
        <div className="flex justify-end border-t border-line px-5 py-2"><TableExport name="soldes-emballages" /></div>
      </div>
    </>
  );
}
