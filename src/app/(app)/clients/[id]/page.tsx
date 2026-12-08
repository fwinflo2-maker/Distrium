import { can } from "@/lib/permissions";
import { STATUSES } from "@/lib/rebates";
import type { StatementDetail } from "@/lib/services/rebates";
import { TONE } from "../../ristournes/StatementList";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { DataTable, Flash, PageHeader, Pill, ReadOnlyNote, Tabs, one, type Column, type SP } from "@/components/ui/list";
import { RowAction } from "@/components/ui/form";
import { PAYMENT_LABELS } from "@/components/charts/SegmentedBar";
import CustomerForm from "../CustomerForm";
import { customerFormContext, outstanding } from "../data";
import { setCustomerStatus } from "../actions";
import { STATUS_PILL } from "../status";
import { Statement, statementRange } from "../Statement";
import { workDate } from "@/lib/services/dashboard";

export const metadata: Metadata = { title: "Fiche client" };

const PAY: Record<string, [string, "success" | "warning" | "danger" | "neutral"]> = { PAID: ["Payé", "success"], PARTIAL: ["Partiel", "warning"], UNPAID: ["Impayé", "danger"] };

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx("customers", "customers.read");
  const own = ctx.has("customers.own");
  const c = await ctx.db.customer.findFirst({ where: { id, ...(own && { salesRepId: ctx.s.uid }) } });
  if (!c) notFound();
  const tab = one(sp, "onglet") || "infos";
  const o = await customerFormContext(ctx);
  const cur = o.currency;

  const [due, type, balances, packagings, salesCount, payCount] = await Promise.all([
    outstanding(ctx, [c.id]).then((m) => m.get(c.id) ?? 0),
    ctx.db.customerType.findFirst({ where: { id: c.customerTypeId } }),
    ctx.db.customerPackagingBalance.findMany({ where: { customerId: c.id } }),
    ctx.db.packaging.findMany(),
    ctx.db.sale.count({ where: { customerId: c.id, status: { not: "DRAFT" } } }),
    ctx.db.payment.count({ where: { customerId: c.id } }),
  ]);
  const crates = balances.reduce((s, b) => s + Number(b.quantity), 0);
  const depositValue = balances.reduce((s, b) => s + Number(b.quantity) * Number(packagings.find((p) => p.id === b.packagingId)?.depositPrice ?? 0), 0);
  const limit = Number(c.creditLimit);
  const canEdit = ctx.has("customers.write") && !c.isWalkIn;
  const base = `/clients/${c.id}`;
  const page = Math.max(1, Number(one(sp, "page")) || 1);

  let body: React.ReactNode = null;
  if (tab === "ventes") {
    const rows = await ctx.db.sale.findMany({ where: { customerId: c.id, status: { not: "DRAFT" } }, orderBy: { date: "desc" }, skip: (page - 1) * 50, take: 50 });
    type R = (typeof rows)[number];
    const cols: Column<R>[] = [
      { key: "n", label: "N°", render: (r) => <span className="font-mono text-[0.82rem]">{r.number}</span> },
      { key: "d", label: "Date", render: (r) => formatDate(r.date) },
      { key: "t", label: "Total TTC", align: "right", render: (r) => formatMoney(r.totalTTC, cur) },
      { key: "due", label: "Total dû", align: "right", render: (r) => formatMoney(r.totalDue, cur) },
      { key: "p", label: "Payé", align: "right", render: (r) => formatMoney(r.paid, cur) },
      { key: "s", label: "Statut", render: (r) => r.status === "CANCELLED" ? <Pill tone="danger"><s>Annulée</s></Pill> : <Pill tone={PAY[r.paymentStatus][1]}>{PAY[r.paymentStatus][0]}</Pill> },
    ];
    body = <DataTable rows={rows} columns={cols} sp={sp} base={base} total={salesCount} page={page} empty="Aucune vente validée pour ce client." />;
  } else if (tab === "paiements") {
    const rows = await ctx.db.payment.findMany({ where: { customerId: c.id }, orderBy: { date: "desc" }, skip: (page - 1) * 50, take: 50 });
    type R = (typeof rows)[number];
    const cols: Column<R>[] = [
      { key: "n", label: "N°", render: (r) => <span className="font-mono text-[0.82rem]">{r.number ?? "—"}</span> },
      { key: "d", label: "Date", render: (r) => formatDate(r.date) },
      { key: "m", label: "Mode", render: (r) => PAYMENT_LABELS[r.mode] ?? r.mode },
      { key: "ref", label: "Référence", render: (r) => r.reference ?? "—" },
      { key: "a", label: "Montant", align: "right", render: (r) => formatMoney(r.amount, cur) },
      { key: "s", label: "Statut", render: (r) => r.status === "CANCELLED" ? <Pill tone="danger"><s>Annulé</s></Pill> : <Pill tone="success">Validé</Pill> },
    ];
    body = <DataTable rows={rows} columns={cols} sp={sp} base={base} total={payCount} page={page} empty="Aucun paiement enregistré." />;
  } else if (tab === "emballages") {
    const rows = balances.map((b) => ({ ...b, p: packagings.find((p) => p.id === b.packagingId) })).filter((b) => Number(b.quantity) !== 0);
    type R = (typeof rows)[number];
    const cols: Column<R>[] = [
      { key: "p", label: "Emballage", render: (r) => r.p?.name ?? "—" },
      { key: "q", label: "Chez le client", align: "right", render: (r) => formatQty(r.quantity) },
      { key: "u", label: "Caution unitaire", align: "right", render: (r) => formatMoney(r.p?.depositPrice ?? 0, cur) },
      { key: "v", label: "Valeur de la caution", align: "right", render: (r) => formatMoney(Number(r.quantity) * Number(r.p?.depositPrice ?? 0), cur) },
      { key: "l", label: "Dernier mouvement", render: (r) => (r.lastMoveAt ? formatDate(r.lastMoveAt) : "—") },
    ];
    body = <DataTable rows={rows} columns={cols} sp={{}} base={base} total={rows.length} page={1} empty="Aucun emballage chez ce client." />;
  } else if (tab === "releve") {
    const r = statementRange(one(sp, "du"), one(sp, "au"), workDate());
    body = (
      <>
        <form className="mb-4 flex flex-wrap items-end gap-3 print:hidden"><input type="hidden" name="onglet" value="releve" />
          <label className="block"><span className="label">Du</span><input type="date" name="du" defaultValue={r.du} className="input mt-2" /></label>
          <label className="block"><span className="label">Au</span><input type="date" name="au" defaultValue={r.au} className="input mt-2" /></label>
          <button className="btn btn-secondary">Afficher</button>
        </form>
        <Statement ctx={ctx} customerId={c.id} from={r.from} to={r.to} currency={cur} />
      </>
    );
  } else if (tab === "ristournes") {
    const rows = await ctx.db.rebateStatement.findMany({ where: { direction: "granted", partyId: c.id }, orderBy: { periodStart: "desc" } });
    type R = (typeof rows)[number];
    const cols: Column<R>[] = [
      { key: "r", label: "Règle", render: (r) => (r.detail as unknown as StatementDetail).rule.name },
      { key: "p", label: "Période", render: (r) => <span className="num">{formatDate(r.periodStart)} – {formatDate(r.periodEnd)}</span> },
      { key: "a", label: "Montant", align: "right", render: (r) => formatMoney(r.amount, cur) },
      { key: "s", label: "Réglé", align: "right", render: (r) => formatMoney(r.settled, cur) },
      { key: "st", label: "Statut", render: (r) => <Pill tone={TONE[r.status]}>{STATUSES[r.status]}</Pill> },
    ];
    body = <DataTable rows={rows} columns={cols} sp={{}} base={base} total={rows.length} page={1} rowHref={can(ctx.s.role, "rebates") ? (r) => `/ristournes/${r.id}` : undefined} empty="Aucun relevé de ristourne pour ce client." />;
  } else {
    body = (
      <>
        {!canEdit && !c.isWalkIn && <ReadOnlyNote />}
        {c.isWalkIn && <ReadOnlyNote>Client de passage générique, utilisé pour les ventes rapides au comptoir. Il ne se modifie pas.</ReadOnlyNote>}
        <CustomerForm {...o} readOnly={!canEdit}
          c={{ id: c.id, code: c.code, name: c.name, customerTypeId: c.customerTypeId, phone: c.phone, district: c.district, city: c.city, salesRepId: c.salesRepId,
            creditLimit: limit, paymentDays: c.paymentDays, depositExempt: c.depositExempt, pickupFee: Number(c.pickupFee), status: c.status }} />
      </>
    );
  }

  return (
    <>
      <PageHeader title={c.name} parent={{ label: own ? "Mes clients" : "Clients", href: "/clients" }}
        sub={<span className="inline-flex flex-wrap items-center gap-2"><span className="font-mono text-[0.86rem]">{c.code}</span><span>{type?.name}</span>{c.isWalkIn ? <Pill tone="info">De passage</Pill> : STATUS_PILL[c.status]}</span>}
        actions={canEdit && (
          c.status === "PENDING" ? <RowAction action={setCustomerStatus} hidden={{ id: c.id, status: "ACTIVE" }} label="Valider le client" />
            : c.status === "ACTIVE" ? <RowAction action={setCustomerStatus} hidden={{ id: c.id, status: "BLOCKED" }} label="Bloquer" tone="danger" confirm={`Bloquer ${c.name} ? Il ne pourra plus acheter à crédit.`} />
              : <RowAction action={setCustomerStatus} hidden={{ id: c.id, status: "ACTIVE" }} label="Débloquer" />
        )} />
      <Flash sp={sp} />
      <section className="kpi-grid mb-6 grid-cols-2 xl:grid-cols-4">
        {[
          ["Encours", formatMoney(due, cur), limit > 0 && due > limit ? "Au-dessus du plafond" : due > 0 ? "Ventes non soldées" : "Rien à encaisser", limit > 0 && due > limit],
          ["Plafond de crédit", limit ? formatMoney(limit, cur) : "Comptant", limit ? `Disponible : ${formatMoney(Math.max(0, limit - due), cur)}` : "Vente au comptant uniquement", false],
          ["Avoir client", formatMoney(c.creditBalance, cur), "À déduire des prochains achats", false],
          ["Emballages dehors", formatQty(crates), `Caution : ${formatMoney(depositValue, cur)}`, false],
        ].map(([l, v, note, bad]) => (
          <div key={String(l)} className="p-5">
            <span className="label">{l}</span>
            <div className={`figure mt-3 !text-[1.5rem] ${bad ? "text-danger" : ""}`}>{v}</div>
            <p className="mt-2 text-[0.82rem] text-ink-3">{note}</p>
          </div>
        ))}
      </section>
      <Tabs current={tab} tabs={[
        { key: "infos", label: "Informations", href: base },
        { key: "ventes", label: "Ventes", href: `${base}?onglet=ventes`, count: salesCount },
        { key: "paiements", label: "Paiements", href: `${base}?onglet=paiements`, count: payCount },
        { key: "emballages", label: "Emballages", href: `${base}?onglet=emballages` },
        { key: "ristournes", label: "Ristournes", href: `${base}?onglet=ristournes` },
        { key: "releve", label: "Relevé de compte", href: `${base}?onglet=releve` },
      ]} />
      {body}
    </>
  );
}
