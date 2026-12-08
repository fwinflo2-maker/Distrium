import Link from "next/link";
import { PageHeader } from "@/components/ui/list";

/** Écran prévu dans un lot ultérieur du cahier des charges. */
export default function ComingSoon({ parent, title, lot }: { parent: string; title: string; lot: string }) {
  return (
    <div>
      <PageHeader title={title} parent={{ label: parent }} />
      <div className="panel max-w-2xl p-7">
        <p className="text-ink-2">Cet écran fait partie du <strong className="font-semibold text-ink">{lot}</strong> du cahier des charges. Il sera livré avec ses règles de gestion et ses critères d&apos;acceptation.</p>
        <Link href="/tableau-de-bord" className="btn btn-secondary mt-5">Retour au tableau de bord</Link>
      </div>
    </div>
  );
}
