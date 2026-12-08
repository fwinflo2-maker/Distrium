import Link from "next/link";
import { NAV } from "@/components/shell/nav";
import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/session";
import { can } from "@/lib/permissions";

const LOTS: Record<string, string> = {
  ventes: "Lot 2 : Flux", achats: "Lot 2 : Flux", emballages: "Lot 2 : Flux", encaissements: "Lot 2 : Flux", caisse: "Lot 2 : Flux", stock: "Lot 2 : Flux",
  clients: "Lot 1 : Socle", catalogue: "Lot 1 : Socle", parametres: "Lot 1 : Socle",
  ristournes: "Lot 3 : Ristournes et pilotage", rapports: "Lot 3 : Ristournes et pilotage", livraisons: "Lot 5 : Livraisons et mobile",
};

export default async function ModulePage({ params }: { params: Promise<{ module: string[] }> }) {
  const s = await requireSession();
  const { module } = await params;
  const href = "/" + module.join("/");
  const item = NAV.find((i) => i.href === "/" + module[0]);
  if (!item) notFound();
  if (!can(s.role, item.area)) redirect("/acces-refuse");
  const child = item.children?.find((c) => c.href === href);
  return (
    <div>
      <p className="text-ink-3">{item.label}</p>
      <h1 className="mt-1 text-[1.85rem] font-semibold leading-tight tracking-[-0.03em]">{child?.label ?? item.label}</h1>
      <div className="panel mt-7 max-w-2xl p-7">
        <p className="text-ink-2">Cet écran fait partie du <strong>{LOTS[module[0]] ?? "prochain lot"}</strong> du cahier des charges. Il sera livré avec ses règles de gestion et ses critères d'acceptation.</p>
        <Link href="/tableau-de-bord" className="btn btn-primary mt-5">Retour au tableau de bord</Link>
      </div>
    </div>
  );
}
