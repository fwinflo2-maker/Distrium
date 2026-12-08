import type { Metadata } from "next";
import Link from "next/link";
import PublicPage from "@/components/brand/PublicPage";
import { contactLinks } from "@/lib/contact";
import { platformSettings } from "@/lib/services/subscription";

export const metadata: Metadata = { title: "Contact", description: "Contacter Distrium et demander une démonstration." };
export const dynamic = "force-dynamic";

export default async function ContactPage() {
  const { whatsapp, mail } = contactLinks(await platformSettings());
  return (
    <PublicPage title="Contact">
      <section>
        <h2>Demander une démonstration</h2>
        {whatsapp || mail ? (
          <>
            <p>Présentez-nous votre dépôt, nous vous montrons Distrium.</p>
            <ul>
              {whatsapp && <li>WhatsApp : <a href={whatsapp.href} target="_blank" rel="noreferrer">{whatsapp.label}</a></li>}
              {mail && <li>E-mail : <a href={mail.href}>{mail.label}</a></li>}
            </ul>
          </>
        ) : <p>Nos coordonnées seront bientôt disponibles sur cette page.</p>}
      </section>
      <section>
        <h2>Vous utilisez déjà Distrium ?</h2>
        <p>Pour un mot de passe ou un accès, adressez-vous à l&apos;administrateur de votre entreprise. <Link href="/connexion">Accéder à mon espace</Link></p>
      </section>
    </PublicPage>
  );
}
