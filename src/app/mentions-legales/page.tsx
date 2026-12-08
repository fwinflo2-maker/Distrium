import type { Metadata } from "next";
import Link from "next/link";
import PublicPage from "@/components/brand/PublicPage";
import { contactLinks } from "@/lib/contact";
import { platformSettings } from "@/lib/services/subscription";

export const metadata: Metadata = { title: "Mentions légales" };
export const dynamic = "force-dynamic";

export default async function LegalNoticePage() {
  const v = await platformSettings();
  const { whatsapp, mail } = contactLinks(v);
  return (
    <PublicPage title="Mentions légales">
      <section>
        <h2>Éditeur</h2>
        <p>Distrium est une solution de {v.legalName || "NEXUS TECHNOLOGIES CORP"}.</p>
        <ul>
          {v.legalAddress && <li>Siège : {v.legalAddress}</li>}
          {v.legalRegistration && <li>Immatriculation : {v.legalRegistration}</li>}
          {v.legalDirector && <li>Responsable de la publication : {v.legalDirector}</li>}
          {whatsapp && <li>WhatsApp : <a href={whatsapp.plain} target="_blank" rel="noreferrer">{whatsapp.label}</a></li>}
          {mail && <li>E-mail : <a href={mail.plain}>{mail.label}</a></li>}
          {!whatsapp && !mail && <li><Link href="/contact">Page de contact</Link></li>}
        </ul>
      </section>
      <section>
        <h2>Hébergement</h2>
        <p>Le service est hébergé par Hostinger (<a href="https://www.hostinger.com" target="_blank" rel="noreferrer">hostinger.com</a>).</p>
      </section>
      <section>
        <h2>Propriété intellectuelle</h2>
        <p>Le nom Distrium, le logiciel, ses textes et ses éléments graphiques ne peuvent être copiés ou réutilisés sans l&apos;accord écrit de leur éditeur. Les données saisies par une entreprise cliente restent les siennes.</p>
      </section>
      <section>
        <h2>Données personnelles</h2>
        <p>Leur traitement est décrit dans la <Link href="/confidentialite">politique de confidentialité</Link>.</p>
      </section>
    </PublicPage>
  );
}
