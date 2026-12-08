import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { scope } from "@/lib/services/scope";
import { Flash, PageHeader, type SP } from "@/components/ui/list";
import SaleEditor from "../SaleEditor";
import { saleFormContext } from "../data";

export const metadata: Metadata = { title: "Vente comptoir" };

/** Vente rapide comptoir (§ 7.4.5) : client comptant, espèces par défaut, validation et impression en un clic. */
export default async function CounterPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("sales", "sales.create", "sales.validate");
  const sc = await scope(ctx, sp);
  const depotId = sc.filter ?? sc.home;
  if (!depotId) return <PageHeader title="Vente comptoir" sub="Créez d'abord un dépôt dans Paramètres › Dépôts." />;
  const f = await saleFormContext(ctx, depotId);
  return (
    <>
      <PageHeader title="Vente comptoir" parent={{ label: "Ventes", href: "/ventes" }} sub={`${sc.depotName(depotId)} · client comptant, espèces. Tapez ou scannez l'article, Entrée pour l'ajouter, F9 pour encaisser.`} />
      <Flash sp={sp} />
      {!f.cashOpen && <p className="mb-5 rounded-[var(--radius-ui)] bg-danger-soft px-4 py-3 text-danger">La caisse est fermée : ouvrez-la dans Caisse › Ouverture / clôture avant d&apos;encaisser.</p>}
      <SaleEditor f={f} mode="counter" />
    </>
  );
}
