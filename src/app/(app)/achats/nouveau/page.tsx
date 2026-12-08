import type { Metadata } from "next";
import Link from "next/link";
import { pageCtx } from "@/lib/auth";
import { scope } from "@/lib/services/scope";
import { PageHeader, type SP } from "@/components/ui/list";
import PurchaseEditor from "../PurchaseEditor";
import { purchaseFormContext } from "../data";

export const metadata: Metadata = { title: "Nouvelle réception" };

export default async function NewPurchasePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("purchases", "purchases.create");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home;
  if (!depotId) return <PageHeader title="Nouvelle réception" sub="Créez d'abord un dépôt dans Paramètres › Dépôts." />;
  const f = await purchaseFormContext(ctx, depotId);
  return (
    <>
      <PageHeader title="Nouvelle réception" parent={{ label: "Achats", href: "/achats" }}
        sub={<span>Dépôt <b className="font-medium text-ink">{sc.depotName(depotId)}</b>{!sc.fixed && sc.depots.length > 1 && <> · changer : {sc.depots.filter((d) => d.id !== depotId).map((d) => <Link key={d.id} className="mr-2 text-brand underline-offset-2 hover:underline" href={`?depot=${d.id}`}>{d.name}</Link>)}</>}
          {!f.canValidate && " · votre réception sera enregistrée en brouillon, le gérant la validera."}</span>} />
      <PurchaseEditor f={f} />
    </>
  );
}
