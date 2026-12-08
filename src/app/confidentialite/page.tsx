import type { Metadata } from "next";
import Link from "next/link";
import PublicPage from "@/components/brand/PublicPage";
import { contactLinks } from "@/lib/contact";
import { platformSettings } from "@/lib/services/subscription";

export const metadata: Metadata = { title: "Politique de confidentialité" };
export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const v = await platformSettings();
  const { mail } = contactLinks(v);
  const editor = v.legalName || "NEXUS TECHNOLOGIES CORP";
  return (
    <PublicPage title="Politique de confidentialité">
      <section>
        <h2>Qui est responsable</h2>
        <p>Chaque entreprise cliente décide des données qu&apos;elle enregistre dans son espace et en est responsable. {editor} exploite la plateforme et les héberge pour son compte.</p>
      </section>
      <section>
        <h2>Données enregistrées</h2>
        <ul>
          <li>Comptes des utilisateurs : nom, identifiant, rôle, téléphone s&apos;il est renseigné. Le mot de passe n&apos;est conservé que sous une forme chiffrée irréversible.</li>
          <li>Journal d&apos;activité : connexions et opérations, avec leur date, leur auteur et, à la connexion, l&apos;adresse IP.</li>
          <li>Clients de l&apos;entreprise : nom, téléphone, quartier, ville et, si elle est relevée, la position du point de vente.</li>
          <li>Activité du dépôt : ventes, achats, stocks, consignes, crédits, paiements et caisse.</li>
          <li>Abonnement : téléphone de contact de l&apos;entreprise et paiements reçus.</li>
        </ul>
      </section>
      <section>
        <h2>Pourquoi</h2>
        <p>Pour fournir le service : ouvrir les accès, tenir les comptes du dépôt, tracer les opérations, protéger les comptes et suivre l&apos;abonnement.</p>
      </section>
      <section>
        <h2>Cookies et stockage sur votre appareil</h2>
        <p>Distrium utilise un cookie de session, nécessaire pour rester connecté (12 heures au plus). Il ne comporte ni publicité ni outil de mesure d&apos;audience.</p>
        <p>Votre navigateur conserve aussi le code entreprise, vos préférences d&apos;affichage, les ventes en cours de saisie et, pour les livreurs, la tournée et les opérations en attente de réseau.</p>
      </section>
      <section>
        <h2>Qui y accède</h2>
        <p>Les utilisateurs de votre entreprise, selon leur rôle ; {editor}, pour l&apos;exploitation et l&apos;assistance ; l&apos;hébergeur, pour le fonctionnement technique.</p>
      </section>
      <section>
        <h2>Vos droits</h2>
        <p>Pour consulter, corriger ou faire supprimer des données vous concernant, adressez-vous à l&apos;administrateur de l&apos;entreprise qui les a enregistrées, ou {mail ? <>écrivez-nous à <a href={mail.plain}>{mail.label}</a></> : <>passez par notre <Link href="/contact">page de contact</Link></>}.</p>
      </section>
    </PublicPage>
  );
}
