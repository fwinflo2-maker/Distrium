import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { Card, DocStatus, Flash, PageHeader, type SP } from "@/components/ui/list";
import DocAction from "@/components/ui/DocAction";
import { returnAction } from "../../actions";

export const metadata: Metadata = { title: "Retour de vides" };
const MODES: Record<string, string> = { cash: "rendue en espèces", debt: "déduite de la dette", credit: "mise en avoir", none: "" };

export default async function ReturnPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx("packaging");
  const sc = await scope(ctx);
  const r = await ctx.db.packagingReturn.findFirst({ where: { id }, include: { lines: true } });
  if (!r) notFound();
  const [customer, packs, users, balances] = await Promise.all([
    ctx.db.customer.findFirst({ where: { id: r.customerId }, select: { id: true, name: true, code: true } }),
    ctx.db.packaging.findMany({ select: { id: true, name: true } }),
    ctx.db.user.findMany({ where: { id: { in: [r.createdById, r.cancelledById].filter(Boolean) as string[] } }, select: { id: true, name: true } }),
    ctx.db.customerPackagingBalance.findMany({ where: { customerId: r.customerId, quantity: { not: 0 } } }),
  ]);
  const who = (u: string | null) => users.find((x) => x.id === u)?.name ?? "—";
  const pname = (pid: string) => packs.find((p) => p.id === pid)?.name ?? "—";
  return (
    <>
      <PageHeader title={r.number ?? "Retour"} parent={{ label: "Retours de vides", href: "/emballages" }}
        sub={<span className="flex flex-wrap items-center gap-2"><DocStatus status={r.status} /> {formatDate(r.date)} · {sc.depotName(r.depotId)} · saisi par {who(r.createdById)}</span>}
        actions={ctx.has("packaging.return") && <Link href={`/emballages/retour?client=${r.customerId}`} className="btn btn-secondary">Nouveau retour pour ce client</Link>} />
      <Flash sp={sp} />
      {r.status === "CANCELLED" && <p className="mb-6 rounded-[var(--radius-ui)] bg-danger-soft px-4 py-3 text-danger">Annulé par {who(r.cancelledById)} le {r.cancelledAt && formatDate(r.cancelledAt)} : {r.cancelReason}</p>}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <Card title={customer?.name ?? "Client"} sub={customer && <Link className="text-brand hover:underline" href={`/clients/${customer.id}`}>{customer.code}</Link>}>
            <table className="w-full text-[0.92rem]">
              <thead><tr className="border-b border-line text-left text-[0.8rem] text-ink-3"><th className="py-2 font-medium">Emballage</th><th className="py-2 text-right font-medium">Bon état</th><th className="py-2 text-right font-medium">Cassés</th></tr></thead>
              <tbody>{r.lines.map((l) => <tr key={l.id} className="border-b border-line last:border-0"><td className="py-2.5">{pname(l.packagingId)}</td><td className="num text-right">{formatQty(l.goodQty)}</td><td className="num text-right">{formatQty(l.brokenQty)}</td></tr>)}</tbody>
            </table>
          </Card>
          <Card title="Solde du client aujourd'hui" sub={balances.length ? undefined : "Le client ne détient plus d'emballages."}>
            {balances.length > 0 && <ul className="divide-y divide-line text-[0.92rem]">{balances.map((b) => <li key={b.id} className="flex justify-between py-2"><span>{pname(b.packagingId)}</span><span className="num">{formatQty(b.quantity)}</span></li>)}</ul>}
          </Card>
        </div>
        <aside className="space-y-4 xl:self-start">
          <div className="panel p-5 text-[0.92rem]">
            <div className="flex items-baseline justify-between"><span className="font-semibold">Caution</span><span className="figure num text-[1.4rem] font-semibold">{formatMoney(r.refundAmount, sc.currency)}</span></div>
            {Number(r.refundAmount) > 0 && <p className="mt-1 text-ink-2">{MODES[r.refundMode]}</p>}
          </div>
          {r.status === "VALIDATED" && ctx.has("packaging.manage") && (
            <div className="panel flex flex-wrap gap-2 p-5"><DocAction action={returnAction} hidden={{ id }} label="Annuler le retour" tone="danger" confirm="Le solde du client, le stock de vides et le remboursement sont rétablis." reason="Motif de l'annulation" /></div>
          )}
        </aside>
      </div>
    </>
  );
}
