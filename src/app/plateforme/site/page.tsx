import type { Metadata } from "next";
import { requirePlatform } from "@/lib/platform";
import { platformSettings } from "@/lib/services/subscription";
import { SiteForm } from "../Forms";
import Header from "../Header";

export const metadata: Metadata = { title: "Site et contact", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SiteSettingsPage() {
  await requirePlatform();
  const v = await platformSettings();
  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <Header title="Site et contact" here="site" />
      <section className="panel p-5">
        <p className="mb-4 text-[0.9rem] text-ink-2">Ces informations s&apos;affichent sur le site public dès l&apos;enregistrement : bouton « Demander une démonstration », page Contact, mentions légales et politique de confidentialité. Un champ vide n&apos;est pas affiché.</p>
        <SiteForm v={{ contactWhatsapp: v.contactWhatsapp ?? "", contactEmail: v.contactEmail ?? "", legalName: v.legalName ?? "", legalAddress: v.legalAddress ?? "", legalRegistration: v.legalRegistration ?? "", legalDirector: v.legalDirector ?? "" }} />
      </section>
    </main>
  );
}
