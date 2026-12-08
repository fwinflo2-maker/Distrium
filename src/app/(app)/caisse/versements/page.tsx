import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { ActionForm, Input, Money } from "@/components/ui/form";
import { Card, DataTable, Disclosure, Filters, Flash, PageHeader, Pill, Totals, dateWhere, listParams, type Column, type SP } from "@/components/ui/list";
import DocAction from "@/components/ui/DocAction";
import { cashEntryAction, saveBankDeposit } from "../actions";

export const metadata: Metadata = { title: "Versements bancaires" };

export default async function BankDepositsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("cash");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home ?? "";
  const { page, skip, take } = listParams(sp, ["date"] as const, "date", "desc");
  const where: Prisma.CashEntryWhereInput = { kind: "bank_deposit", status: { not: "cancelled" }, ...sc.depotWhere, ...dateWhere(sp, sc.today) };
  const [rows, total, sum] = await Promise.all([
    ctx.db.cashEntry.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip, take }),
    ctx.db.cashEntry.count({ where }), ctx.db.cashEntry.aggregate({ where, _sum: { amount: true, chequeAmount: true } }),
  ]);
  type Row = (typeof rows)[number];
  const m = (v: unknown) => formatMoney(Number(v ?? 0), sc.currency);
  const columns: Column<Row>[] = [
    { key: "d", label: "Date", render: (r) => <span className="num">{formatDate(r.date)}</span> },
    { key: "n", label: "N°", render: (r) => <span className="font-mono text-[0.82rem]">{r.number}</span> },
    { key: "b", label: "Banque", render: (r) => r.bankName },
    { key: "r", label: "Bordereau", render: (r) => <span>{r.reference}{r.attachmentUrl && <a href={r.attachmentUrl} target="_blank" className="ml-2 text-brand hover:underline">justificatif</a>}</span> },
    { key: "e", label: "Espèces", align: "right", render: (r) => m(r.amount) },
    { key: "c", label: "Chèques", align: "right", render: (r) => m(r.chequeAmount) },
    { key: "s", label: "Statut", render: (r) => (r.validatedAt ? <Pill tone="success">Validé</Pill> : <Pill tone="warning">À valider</Pill>) },
    { key: "x", label: "", render: (r) => !r.validatedAt && ctx.has("bank.validate") ? <div className="relative z-10"><DocAction action={cashEntryAction} hidden={{ id: r.id, op: "bank_validate" }} label="Valider" confirm="Confirmer que ce versement figure sur le relevé bancaire ?" /></div> : null },
  ];
  return (
    <>
      <PageHeader title="Versements bancaires" parent={{ label: "Caisse" }} sub="Le versement sort de la caisse ; le comptable le valide à réception du relevé bancaire." />
      <Flash sp={sp} />
      {ctx.has("bank.deposit") && (
        <Card title="Nouveau versement">
          <Disclosure summary={<span className="font-medium text-brand">Saisir un versement</span>}>
            <ActionForm action={saveBankDeposit} submitLabel="Enregistrer le versement" hidden={{ depotId }}>
              <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
                <Input name="bankName" label="Banque" required />
                <Input name="reference" label="Référence du bordereau" required />
                <Money name="amount" label="Montant en espèces" required defaultValue={0} />
                <Money name="chequeAmount" label="Montant en chèques" required defaultValue={0} />
                <Input name="attachmentUrl" label="Justificatif (lien vers la photo du bordereau)" className="sm:col-span-2" placeholder="https://…" />
              </div>
            </ActionForm>
          </Disclosure>
        </Card>
      )}
      <Filters sp={sp} period placeholder="Banque ou bordereau" selects={sc.fixed ? [] : [{ name: "depot", label: "Dépôt", options: sc.depotOptions }]} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/caisse/versements" total={total} page={page} exportName="versements" empty="Aucun versement sur cette période."
        foot={<Totals span={4} cells={[m(sum._sum.amount), m(sum._sum.chequeAmount), "", ""]} />} />
    </>
  );
}
