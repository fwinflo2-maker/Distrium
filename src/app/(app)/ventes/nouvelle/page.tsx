import type { Metadata } from "next";
import Link from "next/link";
import { pageCtx } from "@/lib/auth";
import { scope } from "@/lib/services/scope";
import { PageHeader, one, type SP } from "@/components/ui/list";
import SaleEditor from "../SaleEditor";
import { saleFormContext } from "../data";

export const metadata: Metadata = { title: "Nouvelle vente" };

export default async function NewSalePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("sales", "sales.create");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home;
  const transfer = one(sp, "type") === "cession";
  if (!depotId) return <PageHeader title="Nouvelle vente" sub="Créez d'abord un dépôt dans Paramètres › Dépôts." />;
  const f = await saleFormContext(ctx, depotId);
  return (
    <>
      <PageHeader title={transfer ? "Nouvelle cession sortante" : "Nouvelle vente"} parent={{ label: "Ventes", href: "/ventes" }}
        sub={<span>Dépôt <b className="font-medium text-ink">{sc.depotName(depotId)}</b>{!sc.fixed && sc.depots.length > 1 && <> · changer : {sc.depots.filter((d) => d.id !== depotId).map((d) => <Link key={d.id} className="text-brand underline-offset-2 hover:underline" href={`?depot=${d.id}${transfer ? "&type=cession" : ""}`}>{d.name}</Link>)}</>}
          {transfer && " · au prix d'achat, sans TVA ni caution ; la réception est créée en brouillon au dépôt de destination."}</span>} />
      <SaleEditor f={f} mode={transfer ? "transfer" : "normal"} />
    </>
  );
}
