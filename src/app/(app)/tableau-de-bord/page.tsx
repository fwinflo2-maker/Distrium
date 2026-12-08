import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatMoney, formatQty } from "@/lib/money";
import { cashierDashboard, managerDashboard, storekeeperDashboard, todoCounts } from "@/lib/services/dashboard";
import StatTile from "@/components/charts/StatTile";
import BarList, { Empty } from "@/components/charts/BarList";
import SegmentedBar from "@/components/charts/SegmentedBar";
import Progress from "@/components/charts/Progress";
import TrendPanel from "./TrendPanel";
import { Panel, Table } from "./parts";
import AccountantDashboard from "./AccountantDashboard";
import DriverDashboard from "./DriverDashboard";
import SalesDashboard from "./SalesDashboard";

export const metadata: Metadata = { title: "Tableau de bord" };
export const dynamic = "force-dynamic";

function compactMoney(v: number, cur: string) {
  const sym = cur === "XAF" ? "F" : cur;
  if (Math.abs(v) >= 1e6) return { value: (v / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: Math.abs(v) >= 1e7 ? 1 : 2 }), unit: `M ${sym}` };
  return { value: Math.round(v).toLocaleString("fr-FR"), unit: sym };
}

const ACTIONS = {
  sale: { label: "Nouvelle vente", href: "/ventes/nouvelle", key: "F2", icon: "M12 5v14M5 12h14" },
  pay: { label: "Encaisser", href: "/encaissements/nouveau", key: "F3", icon: "M3 7h18v10H3zM7 12h.01M17 12h.01M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5" },
  empties: { label: "Retour de vides", href: "/emballages/retour", key: "F4", icon: "M3 8h18v11H3zM3 12h18M8 8v11M16 8v11M9 4h6" },
  expense: { label: "Dépense", href: "/caisse/mouvements", key: "", icon: "M12 4v16M8 8h6a2 2 0 0 1 0 4h-4a2 2 0 0 0 0 4h6" },
  receive: { label: "Réception d'achat", href: "/achats/nouveau", key: "", icon: "M12 4v11M7 10l5 5 5-5M4 20h16" },
  count: { label: "Inventaire", href: "/stock/inventaires", key: "", icon: "M9 5h10M9 12h10M9 19h10M4 5h.01M4 12h.01M4 19h.01" },
} as const;
type ActionKey = keyof typeof ACTIONS;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ depot?: string }> }) {
  const s = await requireSession("dashboard");
  if (s.role === "SALES") return <SalesDashboard />;
  if (s.role === "ACCOUNTANT") return <AccountantDashboard />;
  if (s.role === "DRIVER") return <DriverDashboard />;
  const company = await prisma.company.findUnique({ where: { tenantId: s.tid } });
  const cur = company?.currency ?? "XAF";
  // Sélecteur de dépôt, réservé à qui voit tous les dépôts.
  const depots = s.allDepots ? await prisma.depot.findMany({ where: { tenantId: s.tid, active: true, isVehicle: false }, orderBy: { code: "asc" } }) : [];
  const asked = (await searchParams).depot;
  const picked = depots.find((d) => d.id === asked)?.id ?? null;
  const scope = { tenantId: s.tid, depotId: s.allDepots ? picked : s.depotId };
  const money = (v: number) => formatMoney(v, cur);
  const today = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Brazzaville" });

  const Header = ({ title, actions }: { title: string; actions: ActionKey[] }) => (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="capitalize text-ink-3">{today}</p>
        <h1 className="mt-1 text-[1.85rem] font-semibold leading-tight tracking-[-0.03em]">{title}</h1>
      </div>
      <div className="flex flex-wrap gap-2">
        {depots.length > 1 && (
          <form method="get" className="mr-2 flex gap-2">
            <select name="depot" defaultValue={picked ?? ""} aria-label="Dépôt" className="input !w-auto"><option value="">Tous les dépôts</option>{depots.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <button className="btn btn-secondary">Afficher</button>
          </form>
        )}
        {actions.map((k, i) => {
          const a = ACTIONS[k];
          return (
            <Link key={k} href={a.href} className={`btn ${i === 0 ? "btn-primary" : "btn-secondary"}`}>
              <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={a.icon} /></svg>
              {a.label}
              {a.key && <span className="kbd">{a.key}</span>}
            </Link>
          );
        })}
      </div>
    </header>
  );

  // ───────────── Caissier : actions de comptoir d'abord (grandes tuiles)
  if (s.role === "CASHIER") {
    const d = await cashierDashboard({ ...scope, userId: s.uid });
    const paid = d.payments.reduce((a, p) => a + p.value, 0);
    return (
      <>
        <header className="mb-7"><p className="capitalize text-ink-3">{today}</p><h1 className="mt-1 text-[1.85rem] font-semibold leading-tight tracking-[-0.03em]">Comptoir</h1></header>
        {!d.session && (
          <Alert tone="danger" title="La caisse n'est pas ouverte." action={{ label: "Ouvrir la caisse", href: "/caisse" }}>
            Les paiements en espèces sont bloqués tant que la caisse reste fermée.
          </Alert>
        )}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Actions">
          {(["sale", "pay", "empties", "expense"] as const).map((k, i) => {
            const a = ACTIONS[k];
            return (
              <Link key={k} href={a.href} className={`flex min-h-[128px] flex-col justify-between rounded-[var(--radius-panel)] p-5 transition-[background-color,border-color,box-shadow] ${i === 0 ? "bg-brand text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_1px_2px_rgb(14_63_42/0.3)] hover:bg-brand-hover" : "panel hover:border-line-strong hover:shadow-[var(--shadow-raised)]"}`}>
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={a.icon} /></svg>
                <span className="flex items-end justify-between text-[1.05rem] font-semibold tracking-[-0.01em]">{a.label}{a.key && <span className="kbd text-sm">{a.key}</span>}</span>
              </Link>
            );
          })}
        </section>
        <section className="kpi-grid mt-4 grid-cols-2 xl:grid-cols-4">
          <StatTile label="Ventes du jour" {...compactMoney(d.sales.ttc, cur)} note={`${d.sales.count} ventes validées`} />
          <StatTile label="Encaissé aujourd'hui" {...compactMoney(paid, cur)} />
          <StatTile label="Solde théorique de caisse" {...(d.theoretical == null ? { value: "—" } : compactMoney(d.theoretical, cur))} />
          <StatTile label="Vides repris aujourd'hui" value={formatQty(d.empties)} unit="casiers" />
        </section>
        <section className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel title="Mes dernières ventes du jour"><SalesTable rows={d.recent.map((r) => ({ n: r.number ?? "Brouillon", c: r.customer.name, t: Number(r.totalTTC), st: r.status === "DRAFT" ? "DRAFT" : r.paymentStatus }))} cur={cur} /></Panel>
          <Panel title="Ventes impayées du jour"><SalesTable rows={d.unpaid.map((r) => ({ n: r.number ?? "", c: r.customer.name, t: Number(r.totalDue) - Number(r.paid), st: r.paymentStatus }))} cur={cur} /></Panel>
        </section>
      </>
    );
  }

  // ───────────── Magasinier
  if (s.role === "STOREKEEPER") {
    const d = await storekeeperDashboard(scope);
    const out = d.rows.filter((r) => r.qty <= 0).length;
    const low = d.rows.filter((r) => r.qty > 0 && r.qty <= r.threshold).length;
    return (
      <>
        <Header title="Magasin" actions={["receive", "count", "empties"]} />
        <Todo items={[
          { n: out, tone: "danger", label: out > 1 ? "articles en rupture" : "article en rupture", href: "/stock" },
          { n: low, tone: "warning", label: "sous le seuil d'alerte", href: "/stock" },
        ]} />
        <section className="kpi-grid grid-cols-2 xl:grid-cols-4">
          <StatTile label="Stock total" value={formatQty(d.totalCases, 0)} unit="casiers" />
          <StatTile label="Vides au dépôt" value={formatQty(d.empties.reduce((a, e) => a + e.empties, 0), 0)} unit="casiers" />
          <StatTile label="Vides à rendre au brasseur" value={formatQty(d.empties.reduce((a, e) => a + e.owed, 0), 0)} unit="casiers" />
          <StatTile label="Réceptions du jour" value={String(d.receipts)} />
        </section>
        <section className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
          <Panel title="Stock par article">
            <Table head={["Article", "Plein", "Frigo", "Seuil", "Statut"]} align={["l", "r", "r", "r", "l"]}
              rows={d.rows.map((r) => [r.name, formatQty(r.qty), formatQty(r.fridge), formatQty(r.threshold), <Status key="s" kind={r.qty <= 0 ? "bad" : r.qty <= r.threshold ? "warn" : "ok"} />])} />
          </Panel>
          <Panel title="Vides par type"><Table head={["Emballage", "Au dépôt", "Dus"]} align={["l", "r", "r"]} rows={d.empties.map((e) => [e.name, formatQty(e.empties), formatQty(e.owed)])} /></Panel>
        </section>
      </>
    );
  }

  // ───────────── Gérant et administrateur
  const [d, todo] = await Promise.all([managerDashboard(scope), todoCounts(scope)]);
  const label = (dt: Date) => dt.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
  const full = (dt: Date) => dt.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const days = Array.from({ length: 30 }, (_, i) => new Date(d.today.getTime() - (29 - i) * 86400_000));
  const byDay = new Map(d.series.map((x) => [x.date.toISOString().slice(0, 10), x]));
  const ca = days.map((dt) => ({ date: full(dt), label: label(dt), value: byDay.get(dt.toISOString().slice(0, 10))?.ttc ?? 0 }));
  const cases = days.map((dt) => ({ date: full(dt), label: label(dt), value: byDay.get(dt.toISOString().slice(0, 10))?.cases ?? 0 }));
  const modes = ["cash", "mobile_money", "cheque", "transfer"].map((k) => ({ key: k, value: d.paymentsToday.find((p) => p.key === k)?.value ?? 0 }));
  const paidToday = modes.reduce((a, p) => a + p.value, 0);

  return (
    <>
      <Header title="Tableau de bord" actions={["sale", "pay", "empties"]} />

      <Todo items={[
        { n: todo.outOfStock, tone: "danger", label: todo.outOfStock > 1 ? "articles en rupture" : "article en rupture", href: "/stock" },
        { n: todo.overLimit, tone: "danger", label: "clients au-dessus du plafond", href: "/clients/creances" },
        { n: todo.overdue.count, tone: "warning", label: `factures échues (${money(todo.overdue.amount)})`, href: "/clients/creances" },
        { n: todo.lowStock, tone: "warning", label: "articles sous le seuil", href: "/stock" },
        { n: todo.staleDrafts, tone: "warning", label: "brouillons de plus de 24 h", href: "/ventes" },
        { n: todo.expensesToValidate, tone: "warning", label: "dépenses à valider", href: "/caisse/mouvements" },
      ]} />

      <section className="kpi-grid grid-cols-2 xl:grid-cols-4" aria-label="Indicateurs clés">
        <StatTile label="Chiffre d'affaires du jour" {...compactMoney(d.caToday.value, cur)} delta={d.caToday.delta} deltaLabel="vs même jour S-1" trend={ca.slice(-14).map((p) => p.value)} />
        <StatTile label="CA du mois" {...compactMoney(d.caMonth.value, cur)} delta={d.caMonth.delta} deltaLabel="vs mois précédent à date" />
        <StatTile label="Casiers vendus (mois)" value={formatQty(d.casesMonth.value, 0)} delta={d.casesMonth.delta} deltaLabel="vs mois précédent" />
        <StatTile label="Encaissements du jour" {...compactMoney(paidToday, cur)} note={`${modes.filter((m) => m.value > 0).length} modes de paiement`} />
        <StatTile label="Créances clients" {...compactMoney(d.receivables.total, cur)} note={`dont ${money(d.receivables.over30)} à plus de 30 j`} href="/clients/creances" />
        <StatTile label="Cautions détenues" {...compactMoney(d.deposits.value, cur)} note={`${formatQty(d.deposits.crates, 0)} emballages chez les clients`} href="/emballages/soldes" />
        <StatTile label="Ristournes à recevoir" {...compactMoney(d.rebatesToReceive, cur)} note="relevés + estimation en cours" href="/ristournes" />
        <StatTile label="Ristournes à reverser" {...compactMoney(d.rebatesToGrant, cur)} note="relevés validés non réglés" href="/ristournes" />
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="panel p-6"><TrendPanel ca={ca} cases={cases} currency={cur} /></div>
        <Panel title="Encaissements du jour" sub="Répartition par mode de paiement">
          <div className="figure mb-6">{money(paidToday)}</div>
          <SegmentedBar parts={modes.map((m) => ({ ...m, display: money(m.value) }))} />
        </Panel>
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]">
        <Panel title="Top 10 articles du mois" sub="En casiers">
          <BarList rows={d.topArticles.map((a) => ({ label: a.name, value: a.cases, display: formatQty(a.cases, 0), tip: `${formatQty(a.cases)} casiers · ${money(a.ttc)}` }))} />
        </Panel>
        <Panel title="Top 10 clients du mois" sub="CA, casiers, créance et emballages dehors">
          {d.topCustomers.length ? (
            <Table head={["Client", "CA", "Casiers", "Créance", "Emb."]} align={["l", "r", "r", "r", "r"]}
              rows={d.topCustomers.map((c) => [<span key="n"><span className="font-medium">{c.name}</span> <span className="text-[0.8rem] text-ink-3">{c.type}</span></span>, money(c.ttc), formatQty(c.cases, 0), c.due > 0 ? money(c.due) : "—", formatQty(c.crates, 0)])} />
          ) : <Empty />}
        </Panel>
      </section>

      <section className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Articles sous le seuil" sub="Stock, seuil et jours de stock restants">
          {d.lowStock.length ? <Table head={["Article", "Stock", "Seuil", "Jours"]} align={["l", "r", "r", "r"]} rows={d.lowStock.map((r) => [r.name, formatQty(r.stock), formatQty(r.threshold), r.days == null ? "—" : formatQty(r.days, 1)])} /> : <Empty text="Tous les articles sont au-dessus du seuil." />}
        </Panel>
        <Panel title="Au-dessus du plafond de crédit">
          {d.overLimit.length ? <Table head={["Client", "Encours", "Plafond"]} align={["l", "r", "r"]} rows={d.overLimit.map((r) => [r.name, money(r.due), money(r.limit)])} /> : <Empty text="Aucun client au-dessus de son plafond." />}
        </Panel>
        <Panel title="Objectifs brasseur" sub="Période en cours">
          {d.objectives.length ? (
            <div className="space-y-5">
              {d.objectives.map((o) => o.progress != null ? (
                <Progress key={o.name} label={o.name} pct={o.progress} sub={`${formatQty(o.quantity, 0)} / ${formatQty(o.target ?? 0, 0)} casiers`} right={`${o.daysLeft} j restants`} />
              ) : (
                <div key={o.name} className="flex items-baseline justify-between gap-3 border-b border-line pb-3 last:border-0"><span className="font-medium">{o.name}</span><span className="num font-medium">{money(o.estimate)}</span></div>
              ))}
            </div>
          ) : <Empty text="Aucune règle de ristourne active." />}
        </Panel>
      </section>
    </>
  );
}

// ───────────── Composants de page

type Tone = "danger" | "warning";
const TONE: Record<Tone, { box: string; dot: string; icon: string }> = {
  danger: { box: "border-danger/20 bg-danger-soft text-danger", dot: "text-danger", icon: "M12 8v5M12 16.5v.01M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0" },
  warning: { box: "border-warning-line bg-warning-soft text-warning", dot: "text-warning", icon: "M12 7v6M12 16.5v.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18" },
};

/** Exceptions d'abord : seules les lignes non nulles s'affichent, chacune mène à l'écran qui la règle. */
function Todo({ items }: { items: { n: number; tone: Tone; label: string; href: string }[] }) {
  const open = items.filter((i) => i.n > 0);
  return (
    <section className="mb-4" aria-labelledby="todo-title">
      <div className="mb-3 flex items-baseline gap-2.5">
        <h2 id="todo-title" className="text-[1rem] font-semibold">À traiter aujourd&apos;hui</h2>
        {open.length > 0 && <span className="num text-[0.86rem] text-ink-3">{open.length} point{open.length > 1 ? "s" : ""}</span>}
      </div>
      {open.length === 0 ? (
        <p className="flex items-center gap-2.5 rounded-[var(--radius-panel)] border border-line px-4 py-3.5 text-ink-2">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-success-soft text-success">
            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" aria-hidden><path d="M5 10.5 8.5 14 15 6.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          Rien à signaler pour le moment.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {open.map((i) => (
            <li key={i.label}>
              <Link href={i.href} className="group inline-flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-ui)] border border-line bg-layer pl-3 pr-3.5 text-[0.9rem] text-ink-2 shadow-[0_1px_2px_rgb(23_32_28/0.04)] transition-[border-color,box-shadow,color] hover:border-line-strong hover:text-ink hover:shadow-[var(--shadow-raised)]">
                <svg viewBox="0 0 24 24" className={`h-[17px] w-[17px] ${TONE[i.tone].dot}`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={TONE[i.tone].icon} /></svg>
                <span className="num font-semibold text-ink">{i.n}</span>
                <span>{i.label}</span>
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-ink-3 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 3.5 10.5 8 6 12.5" /></svg>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Alert({ tone, title, children, action }: { tone: Tone; title: string; children: React.ReactNode; action?: { label: string; href: string } }) {
  return (
    <div role="alert" className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-panel)] border px-5 py-4 ${TONE[tone].box}`}>
      <p className="flex items-center gap-3">
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={TONE[tone].icon} /></svg>
        <span><strong className="font-semibold">{title}</strong> {children}</span>
      </p>
      {action && <Link href={action.href} className="btn bg-danger text-white hover:brightness-110">{action.label}</Link>}
    </div>
  );
}

function Status({ kind }: { kind: "ok" | "warn" | "bad" }) {
  const m = { ok: ["Disponible", "bg-success-soft text-success"], warn: ["Sous le seuil", "bg-warning-soft text-warning"], bad: ["Rupture", "bg-danger-soft text-danger"] }[kind];
  return <span className={`pill ${m[1]}`}>{m[0]}</span>;
}

function SalesTable({ rows, cur }: { rows: { n: string; c: string; t: number; st: string }[]; cur: string }) {
  const lbl: Record<string, [string, string]> = {
    PAID: ["Payé", "bg-success-soft text-success"], PARTIAL: ["Partiel", "bg-warning-soft text-warning"],
    UNPAID: ["Impayé", "bg-danger-soft text-danger"], DRAFT: ["Brouillon", "bg-layer-2 text-ink-2"],
  };
  return <Table head={["N°", "Client", "Montant", "Statut"]} align={["l", "l", "r", "l"]}
    rows={rows.map((r) => [<span key="n" className="num font-mono text-[0.8rem] text-ink-2">{r.n}</span>, r.c, formatMoney(r.t, cur), <span key="s" className={`pill ${lbl[r.st]?.[1] ?? ""}`}>{lbl[r.st]?.[0] ?? r.st}</span>])} />;
}
