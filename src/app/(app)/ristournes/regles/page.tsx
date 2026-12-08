import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney, formatQty } from "@/lib/money";
import { METHODS, PERIODS, type Method, type Period } from "@/lib/rebates";
import { scope } from "@/lib/services/scope";
import { Active, DataTable, Flash, NewButton, PageHeader, type Column, type SP } from "@/components/ui/list";

export const metadata: Metadata = { title: "Règles de ristourne" };

export default async function RulesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("rebates", "rebates.manage");
  const sc = await scope(ctx);
  const rows = await ctx.db.rebateRule.findMany({ orderBy: { createdAt: "asc" } });
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "n", label: "Règle", render: (r) => <span className="font-medium">{r.name}{r.exclusive && <span className="ml-2 text-[0.8rem] text-ink-3">exclusive</span>}</span> },
    { key: "d", label: "Sens", render: (r) => (r.direction === "received" ? "Reçue" : "Accordée") },
    { key: "m", label: "Méthode", render: (r) => METHODS[r.method as Method] },
    { key: "v", label: "Valeur", align: "right", render: (r) => r.method === "tiers" ? `${(r.tiers as unknown as unknown[])?.length ?? 0} palier(s)` : r.method === "percent" ? `${formatQty(r.value, 2)} %` : r.method === "target" ? `${formatMoney(r.value, sc.currency)} à ${formatQty(r.target ?? 0)}` : `${formatMoney(r.value, sc.currency)} / casier` },
    { key: "p", label: "Périodicité", render: (r) => PERIODS[r.period as Period] },
    { key: "s", label: "Validité", render: (r) => <span className="num">{formatDate(r.startDate)}{r.endDate ? ` – ${formatDate(r.endDate)}` : " →"}</span> },
    { key: "a", label: "État", render: (r) => <Active on={r.active} /> },
  ];
  return (
    <>
      <PageHeader title="Règles de ristourne" parent={{ label: "Ristournes", href: "/ristournes" }} actions={<NewButton href="/ristournes/regles/nouvelle" label="Nouvelle règle" />} />
      <Flash sp={sp} />
      <DataTable rows={rows} columns={columns} sp={sp} base="/ristournes/regles" total={rows.length} page={1} rowHref={(r) => `/ristournes/regles/${r.id}`} empty="Aucune règle. Créez la première avec « Nouvelle règle »." />
    </>
  );
}
