import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/money";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_MODES } from "@/lib/flows";
import { scope } from "@/lib/services/scope";
import { ActionForm, Input, Money, Select } from "@/components/ui/form";
import { Card, DataTable, Disclosure, Filters, Flash, PageHeader, Pill, dateWhere, listParams, one, type Column, type SP } from "@/components/ui/list";
import DocAction from "@/components/ui/DocAction";
import { cashEntryAction, saveCashEntry } from "../actions";

export const metadata: Metadata = { title: "Entrées et dépenses" };
const STATUS = { validated: <Pill tone="success">Validée</Pill>, to_validate: <Pill tone="warning">À valider</Pill>, cancelled: <span className="pill bg-danger-soft text-danger line-through">Annulée</span> } as Record<string, React.ReactNode>;

export default async function CashEntriesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("cash");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home ?? "";
  const { q, page, skip, take } = listParams(sp, ["date"] as const, "date", "desc");
  const where: Prisma.CashEntryWhereInput = {
    kind: one(sp, "type") === "in" ? "in" : one(sp, "type") === "out" ? "out" : { in: ["in", "out"] }, ...sc.depotWhere, ...dateWhere(sp, sc.today),
    ...(q && { OR: [{ label: { contains: q } }, { number: { contains: q } }, { category: { contains: q } }] }),
    ...(one(sp, "statut") && { status: one(sp, "statut") }),
  };
  const [rows, total] = await Promise.all([ctx.db.cashEntry.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip, take }), ctx.db.cashEntry.count({ where })]);
  const users = await ctx.db.user.findMany({ where: { id: { in: rows.map((r) => r.createdById) } }, select: { id: true, name: true } });
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "d", label: "Date", render: (r) => <span className="num whitespace-nowrap">{formatDate(r.date)}</span> },
    { key: "n", label: "N°", render: (r) => <span className="font-mono text-[0.82rem]">{r.number ?? "—"}</span> },
    { key: "k", label: "Type", render: (r) => (r.kind === "in" ? "Entrée" : "Dépense") },
    { key: "c", label: "Catégorie", render: (r) => r.category },
    { key: "l", label: "Libellé", render: (r) => <span>{r.label}{r.attachmentUrl && <a href={r.attachmentUrl} target="_blank" className="ml-2 text-brand hover:underline">justificatif</a>}</span> },
    { key: "u", label: "Par", render: (r) => users.find((u) => u.id === r.createdById)?.name ?? "—" },
    { key: "a", label: "Montant", align: "right", render: (r) => <span className={r.kind === "in" ? "text-success" : ""}>{r.kind === "in" ? "+" : "−"} {formatMoney(r.amount, sc.currency)}</span> },
    { key: "s", label: "Statut", render: (r) => STATUS[r.status] },
    { key: "x", label: "", render: (r) => <div className="relative z-10 flex flex-wrap justify-end gap-1">
      {r.status === "to_validate" && ctx.has("cash.supervise") && <DocAction action={cashEntryAction} hidden={{ id: r.id, op: "validate" }} label="Valider" confirm="Valider cette dépense ?" />}
      {r.status !== "cancelled" && !r.sourceType && ctx.has("cash.operate") && <DocAction action={cashEntryAction} hidden={{ id: r.id, op: "cancel" }} label="Annuler" tone="ghost" reason="Motif" />}
    </div> },
  ];
  return (
    <>
      <PageHeader title="Entrées et dépenses" parent={{ label: "Caisse" }} />
      <Flash sp={sp} />
      {ctx.has("cash.operate") && (
        <Card title="Nouveau mouvement" sub={`Au-delà de ${formatMoney(sc.cfg.cash.cashierExpenseCap, sc.currency)}, une dépense saisie par un caissier attend la validation du gérant.`}>
          <Disclosure summary={<span className="font-medium text-brand">Saisir une entrée ou une dépense</span>} open={one(sp, "nouveau") === "1"}>
            <ActionForm action={saveCashEntry} submitLabel="Enregistrer" hidden={{ depotId }}>
              <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
                <Select name="kind" label="Type" required defaultValue="out" options={[{ value: "out", label: "Dépense" }, { value: "in", label: "Entrée" }]} />
                <Select name="category" label="Catégorie" required placeholder="Choisir…" options={[...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES.filter((c) => !EXPENSE_CATEGORIES.includes(c))].map((c) => ({ value: c, label: c }))} />
                <Money name="amount" label="Montant" required />
                <Select name="mode" label="Mode" required defaultValue="cash" options={(sc.cfg.cash.paymentModes as string[]).map((m) => ({ value: m, label: PAYMENT_MODES[m] ?? m }))} />
                <Input name="label" label="Libellé" required className="sm:col-span-2" />
                <Input name="attachmentUrl" label="Justificatif (lien vers la photo ou le PDF)" className="sm:col-span-2" placeholder="https://…" />
              </div>
            </ActionForm>
          </Disclosure>
        </Card>
      )}
      <Filters sp={sp} period placeholder="Libellé, n° ou catégorie" selects={[
        ...(sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]),
        { name: "type", label: "Type", options: [{ value: "in", label: "Entrées" }, { value: "out", label: "Dépenses" }] },
        { name: "statut", label: "Statut", options: [{ value: "to_validate", label: "À valider" }, { value: "validated", label: "Validées" }, { value: "cancelled", label: "Annulées" }] },
      ]} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/caisse/mouvements" total={total} page={page} exportName="entrees-depenses" empty="Aucune entrée ni dépense sur cette période." />
    </>
  );
}
