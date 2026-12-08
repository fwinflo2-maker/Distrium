import type { Metadata } from "next";
import Link from "next/link";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { Filters, PageHeader, one, type SP } from "@/components/ui/list";
import TableExport from "@/components/ui/TableExport";

export const metadata: Metadata = { title: "Créances clients" };

const BUCKETS = [{ k: "b0", label: "0 à 30 j", max: 30 }, { k: "b30", label: "31 à 60 j", max: 60 }, { k: "b60", label: "61 à 90 j", max: 90 }, { k: "b90", label: "Plus de 90 j", max: Infinity }] as const;

/** Balance âgée (§ 7.3) : reste dû par client réparti par ancienneté des ventes, plafond et dernier paiement. */
export default async function ReceivablesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("customers", "customers.read");
  const sc = await scope(ctx, sp);
  const own = ctx.has("customers.own");
  const q = one(sp, "q"), rep = one(sp, "commercial"), over = one(sp, "depassement") === "1";
  const [sales, reps] = await Promise.all([
    ctx.db.sale.findMany({
      where: { ...sc.depotWhere, status: "VALIDATED", paymentStatus: { not: "PAID" }, customer: { ...(own ? { salesRepId: ctx.s.uid } : rep ? { salesRepId: rep } : {}), ...(q && { OR: [{ name: { contains: q } }, { code: { contains: q } }] }) } },
      select: { customerId: true, date: true, totalDue: true, paid: true, customer: { select: { id: true, name: true, code: true, phone: true, creditLimit: true, paymentDays: true } } },
    }),
    own ? [] : ctx.db.user.findMany({ where: { role: "SALES", active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  type Row = { id: string; name: string; code: string; phone: string | null; limit: number; total: number; overdue: number; b: Record<string, number>; oldest: Date };
  const map = new Map<string, Row>();
  for (const s of sales) {
    const rest = Number(s.totalDue) - Number(s.paid);
    if (rest <= 0.005) continue;
    const r = map.get(s.customerId) ?? { id: s.customer.id, name: s.customer.name, code: s.customer.code, phone: s.customer.phone, limit: Number(s.customer.creditLimit), total: 0, overdue: 0, b: {}, oldest: s.date };
    const age = Math.floor((sc.today.getTime() - s.date.getTime()) / 86400_000);
    const k = BUCKETS.find((x) => age <= x.max)!.k;
    r.b[k] = (r.b[k] ?? 0) + rest; r.total += rest;
    if (age > s.customer.paymentDays) r.overdue += rest;
    if (s.date < r.oldest) r.oldest = s.date;
    map.set(s.customerId, r);
  }
  const ids = [...map.keys()];
  const lastPay = ids.length ? await ctx.db.payment.groupBy({ by: ["customerId"], where: { customerId: { in: ids }, status: "VALIDATED" }, _max: { date: true } }) : [];
  const rows = [...map.values()].filter((r) => !over || (r.limit > 0 && r.total > r.limit)).sort((a, b) => b.total - a.total);
  const sum = (f: (r: Row) => number) => rows.reduce((s, r) => s + f(r), 0);
  const m = (v: number) => formatMoney(v, sc.currency);
  return (
    <>
      <PageHeader title="Créances clients" parent={{ label: "Clients", href: "/clients" }} sub={`${rows.length} client(s) · ${m(sum((r) => r.total))} à encaisser dont ${m(sum((r) => r.overdue))} échus`} />
      <Filters sp={sp} placeholder="Client ou code client" selects={[
        ...(sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]),
        ...(own ? [] : [{ name: "commercial", label: "Commercial", options: (reps as { id: string; name: string }[]).map((u) => ({ value: u.id, label: u.name })) }]),
        { name: "depassement", label: "Plafond", options: [{ value: "1", label: "Au-dessus du plafond" }] },
      ]} />
      <div className="panel overflow-x-auto">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">Client</th>{BUCKETS.map((b) => <th key={b.k} className="px-3 text-right font-medium">{b.label}</th>)}<th className="px-3 text-right font-medium">Total dû</th><th className="px-3 text-right font-medium">Échu</th><th className="px-3 text-right font-medium">Plafond</th><th className="px-5 font-medium">Dernier paiement</th></tr></thead>
          <tbody>
            {rows.map((r) => { const lp = lastPay.find((x) => x.customerId === r.id)?._max.date; return (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="px-5 py-2.5"><Link href={`/clients/${r.id}?onglet=releve`} className="font-medium hover:text-brand">{r.name}</Link> <span className="text-ink-3">{r.code}</span>{r.phone && <div className="text-[0.82rem] text-ink-3">{r.phone}</div>}</td>
                {BUCKETS.map((b) => <td key={b.k} className={`num px-3 text-right ${b.k === "b90" && r.b[b.k] ? "font-semibold text-danger" : ""}`}>{r.b[b.k] ? m(r.b[b.k]) : <span className="text-ink-3">—</span>}</td>)}
                <td className="num px-3 text-right font-semibold">{m(r.total)}</td>
                <td className={`num px-3 text-right ${r.overdue ? "text-danger" : "text-ink-3"}`}>{r.overdue ? m(r.overdue) : "—"}</td>
                <td className={`num px-3 text-right ${r.limit > 0 && r.total > r.limit ? "font-semibold text-danger" : "text-ink-2"}`}>{r.limit ? m(r.limit) : "Comptant"}</td>
                <td className="num px-5">{lp ? formatDate(lp) : <span className="text-ink-3">jamais</span>}{ctx.has("payments.create") && <Link href={`/encaissements/nouveau?client=${r.id}`} className="ml-3 text-[0.84rem] text-brand hover:underline">Encaisser</Link>}</td>
              </tr>); })}
            {rows.length === 0 && <tr><td colSpan={9} className="px-5 py-10 text-center text-ink-3">Aucune créance : toutes les ventes sont soldées.</td></tr>}
          </tbody>
          {rows.length > 0 && <tfoot><tr className="border-t border-line bg-layer-2/60 font-semibold"><td className="px-5 py-2.5">Total</td>{BUCKETS.map((b) => <td key={b.k} className="num px-3 text-right">{m(sum((r) => r.b[b.k] ?? 0))}</td>)}<td className="num px-3 text-right">{m(sum((r) => r.total))}</td><td className="num px-3 text-right">{m(sum((r) => r.overdue))}</td><td colSpan={2} /></tr></tfoot>}
        </table>
        <div className="flex items-center justify-between border-t border-line px-5 py-2 text-[0.84rem] text-ink-3"><span>Ancienneté comptée depuis la date de la vente ; « échu » : au-delà du délai de paiement du client.</span><TableExport name="creances-clients" /></div>
      </div>
    </>
  );
}
