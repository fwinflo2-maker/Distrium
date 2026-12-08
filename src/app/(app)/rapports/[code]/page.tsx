import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { reportsFor, type Cell, type ColType } from "@/lib/services/reports";
import { iso, scope } from "@/lib/services/scope";
import { one, PageHeader, type SP } from "@/components/ui/list";
import TableExport from "@/components/ui/TableExport";

export const metadata: Metadata = { title: "Rapport" };

const day = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + "T00:00:00Z") : null);

export default async function ReportPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<SP> }) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx("reports");
  const report = reportsFor(ctx.s.role).find((r) => r.code === code);
  if (!report?.run) notFound();
  const sc = await scope(ctx, sp);
  const from = day(one(sp, "du")) ?? new Date(Date.UTC(sc.today.getUTCFullYear(), sc.today.getUTCMonth(), 1));
  const last = day(one(sp, "au")) ?? sc.today;
  const users = report.filters?.user ? await ctx.db.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [];
  const userId = users.some((u) => u.id === one(sp, "utilisateur")) ? one(sp, "utilisateur") : null;
  const data = await report.run({ ctx, from, to: new Date(last.getTime() + 86400_000), depot: sc.depotWhere, userId, today: sc.today });

  const show = (v: Cell, type: ColType = "text") => {
    if (v == null || v === "") return "—";
    if (type === "money") return formatMoney(Number(v), sc.currency);
    if (type === "qty") return formatQty(Number(v), 2);
    if (type === "date") return formatDate(v as Date);
    if (type === "datetime") return (v as Date).toLocaleString("fr-FR", { timeZone: "Africa/Douala", dateStyle: "short", timeStyle: "short" });
    return String(v);
  };
  const right = (t?: ColType) => (t === "money" || t === "qty" ? "num text-right" : "text-left");
  const totals = data.columns.some((c) => c.total) && data.rows.length > 1;
  const f = report.filters;

  return (
    <>
      <PageHeader title={report.title} parent={{ label: "Rapports", href: "/rapports" }} sub={f?.period ? `Du ${formatDate(from)} au ${formatDate(last)}` : report.summary} />
      {f && (
        <form method="get" className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
          {f.period && <>
            <label className="block"><span className="label">Du</span><input type="date" name="du" defaultValue={iso(from)} className="input mt-2" /></label>
            <label className="block"><span className="label">Au</span><input type="date" name="au" defaultValue={iso(last)} className="input mt-2" /></label>
          </>}
          {f.depot && !sc.fixed && <label className="block"><span className="label">Dépôt</span><select name="depot" defaultValue={sc.filter ?? ""} className="input mt-2"><option value="">Tous les dépôts</option>{sc.depotOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}
          {f.user && <label className="block"><span className="label">Utilisateur</span><select name="utilisateur" defaultValue={userId ?? ""} className="input mt-2"><option value="">Tous</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
          <button className="btn btn-secondary">Afficher</button>
        </form>
      )}
      <div className="panel overflow-x-auto">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-[0.8rem] text-ink-3">{data.columns.map((c) => <th key={c.label} className={`px-4 py-2.5 font-medium ${right(c.type)}`}>{c.label}</th>)}</tr></thead>
          <tbody>
            {data.rows.map((r, i) => <tr key={i} className="border-b border-line last:border-0">{r.map((v, j) => <td key={j} className={`px-4 py-2.5 ${right(data.columns[j].type)}`}>{show(v, data.columns[j].type)}</td>)}</tr>)}
            {data.rows.length === 0 && <tr><td colSpan={data.columns.length} className="px-4 py-10 text-center text-ink-3">Aucune donnée pour ces filtres.</td></tr>}
          </tbody>
          {totals && <tfoot><tr className="border-t border-line bg-layer-2/60 font-semibold">{data.columns.map((c, j) => <td key={j} className={`px-4 py-2.5 ${right(c.type)}`}>{c.total ? show(data.rows.reduce((a, r) => a + Number(r[j] ?? 0), 0), c.type) : j === 0 ? "Total" : ""}</td>)}</tr></tfoot>}
        </table>
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2 text-[0.84rem] text-ink-3"><span>{data.note ?? `${data.rows.length} ligne(s)`}</span><TableExport name={`${report.code}-${report.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} /></div>
      </div>
    </>
  );
}
