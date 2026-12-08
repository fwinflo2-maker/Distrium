import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/flows";
import { scope } from "@/lib/services/scope";
import { sessionBalance } from "@/lib/services/ledger";
import { ActionForm, Money } from "@/components/ui/form";
import { Card, Flash, PageHeader, ReadOnlyNote, type SP } from "@/components/ui/list";
import CloseForm from "./CloseForm";
import { openCash } from "./actions";

export const metadata: Metadata = { title: "Caisse" };

export default async function CashPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("cash");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home ?? "";
  const m = (v: unknown) => formatMoney(Number(v ?? 0), sc.currency);
  const [open, history] = await Promise.all([
    ctx.db.cashSession.findFirst({ where: { depotId, closedAt: null, ...(sc.cfg.cash.singleRegister ? {} : { userId: ctx.s.uid }) }, orderBy: { openedAt: "desc" } }),
    ctx.db.cashSession.findMany({ where: { depotId, closedAt: { not: null } }, orderBy: { openedAt: "desc" }, take: 10 }),
  ]);
  const bal = open ? await prisma.$transaction((tx) => sessionBalance(tx, ctx.s.tid, open.id)) : null;
  const users = await ctx.db.user.findMany({ where: { id: { in: [open?.userId, ...history.map((h) => h.userId)].filter(Boolean) as string[] } }, select: { id: true, name: true } });
  const who = (id: string) => users.find((u) => u.id === id)?.name ?? "—";
  const canOperate = ctx.has("cash.operate");
  return (
    <>
      <PageHeader title="Ouverture / clôture" parent={{ label: "Caisse" }} sub={`${sc.depotName(depotId)}${sc.cfg.cash.singleRegister ? " · caisse unique" : " · une caisse par caissier"}`}
        actions={!sc.fixed && sc.depots.length > 1 && <form className="flex gap-2"><select name="depot" defaultValue={depotId} className="input !min-h-10 !w-auto">{sc.depots.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select><button className="btn btn-secondary !min-h-10">Afficher</button></form>} />
      <Flash sp={sp} />
      {!canOperate && <ReadOnlyNote />}
      {!open ? (
        <Card title="La caisse est fermée" sub={history[0] ? `Dernière clôture le ${formatDate(history[0].closedAt!)} : compté ${m(history[0].counted)}.` : "Première ouverture de caisse pour ce dépôt."}>
          {canOperate && (
            <ActionForm action={openCash} submitLabel="Ouvrir la caisse" hidden={{ depotId }}>
              <div className="max-w-xs"><Money name="openingFloat" label="Fond de caisse" required defaultValue={history[0]?.counted ? Number(history[0].counted) : 0} hint="Prérempli avec le compté de la dernière clôture." /></div>
            </ActionForm>
          )}
        </Card>
      ) : (
        <>
          <section className="kpi-grid mb-6">
            {[["Fond de caisse", bal!.opening], ["Encaissements espèces", bal!.cashIn], ["Autres entrées", bal!.inn], ["Sorties et versements", bal!.out]].map(([k, v]) => (
              <div key={k as string} className="p-5"><div className="text-[0.86rem] text-ink-3">{k}</div><div className="figure num mt-1 text-[1.4rem] font-semibold">{m(v)}</div></div>
            ))}
          </section>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <Card title="Clôture" sub={`Ouverte par ${who(open.userId)} le ${formatDate(open.openedAt)} à ${open.openedAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Brazzaville" })}. Comptez la caisse par coupure.`}>
              {canOperate ? <CloseForm sessionId={open.id} expected={bal!.expected} mobileExpected={bal!.byMode.mobile_money ?? 0} threshold={sc.cfg.cash.closingGapThreshold} currency={sc.currency} /> : <p className="text-ink-3">Solde théorique : {m(bal!.expected)}</p>}
            </Card>
            <Card title="Encaissements par mode">
              <ul className="space-y-2 text-[0.92rem]">{Object.entries(bal!.byMode).map(([k, v]) => <li key={k} className="flex justify-between"><span>{PAYMENT_MODES[k] ?? k}</span><span className="num">{m(v)}</span></li>)}
                {Object.keys(bal!.byMode).length === 0 && <li className="text-ink-3">Aucun encaissement pour l&apos;instant.</li>}</ul>
            </Card>
          </div>
        </>
      )}
      {history.length > 0 && (
        <Card title="Dernières clôtures">
          <table className="w-full text-[0.92rem]">
            <thead><tr className="border-b border-line text-left text-[0.8rem] text-ink-3"><th className="py-2 font-medium">Date</th><th className="py-2 font-medium">Caissier</th><th className="py-2 text-right font-medium">Théorique</th><th className="py-2 text-right font-medium">Compté</th><th className="py-2 text-right font-medium">Écart</th><th className="py-2 pl-4 font-medium">Motif</th></tr></thead>
            <tbody>{history.map((h) => { const d = Number(h.difference ?? 0); return (
              <tr key={h.id} className="border-b border-line last:border-0"><td className="num py-2.5">{formatDate(h.openedAt)}</td><td>{who(h.userId)}</td><td className="num text-right">{m(h.expected)}</td><td className="num text-right">{m(h.counted)}</td>
                <td className={`num text-right font-medium ${d === 0 ? "text-success" : Math.abs(d) > sc.cfg.cash.closingGapThreshold ? "text-danger" : "text-warning"}`}>{d > 0 ? "+" : ""}{m(d)}</td><td className="pl-4 text-ink-2">{h.differenceReason ?? ""}</td></tr>); })}</tbody>
          </table>
        </Card>
      )}
    </>
  );
}
