import type { Metadata } from "next";
import Link from "next/link";
import { readSession } from "@/lib/session";
import { Logo } from "@/components/shell/Logo";
import CasierAnime from "@/components/brand/CasierAnime";
import Bubbles from "@/components/brand/Bubbles";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Connexion" };

export default async function ConnexionPage() {
  // Pas de redirection immédiate : le formulaire affiche la bienvenue avant d'ouvrir l'espace.
  const signedIn = !!(await readSession());
  return (
    <main className="relative isolate h-dvh overflow-x-hidden overflow-y-auto bg-side text-side-ink">
      {/* Halo vert bouteille derrière le casier */}
      <div aria-hidden className="fixed inset-0 -z-10 bg-[radial-gradient(60%_55%_at_30%_48%,#1f5a3d_0%,#143726_45%,#0c2017_100%)]" />
      <Bubbles className="fixed inset-0 -z-10 h-full w-full" density={1.1} />

      <div className="mx-auto flex min-h-full max-w-[1400px] flex-col lg:grid lg:h-full lg:min-h-[560px] lg:grid-cols-[7fr_5fr] lg:grid-rows-1">
        <section className="flex min-h-0 flex-1 flex-col px-6 pt-4 sm:px-10 lg:py-[min(2.5rem,3.5dvh)]">
          <div className="flex items-center justify-between">
            <Link href="/" aria-label="Accueil Distrium"><Logo dark /></Link>
            <Link href="/" className="text-[0.9rem] text-side-ink underline-offset-4 hover:text-white hover:underline lg:hidden">Découvrir Distrium</Link>
          </div>
          <div className="relative -mx-6 min-h-0 flex-1 lg:mx-0">
            <CasierAnime className="absolute inset-0" />
          </div>
          <div className="hidden max-w-xl pb-2 lg:block">
            <h1 className="login-title text-[clamp(1.6rem,min(3.6vw,5.4dvh),3.4rem)] font-medium leading-[1.02] tracking-[-0.045em] text-white">
              La maîtrise de<br />votre activité<br /><span className="text-[#d6b77d]">commence ici.</span>
            </h1>
            <p className="login-lead mt-4 max-w-md text-[1.02rem] leading-relaxed text-side-ink">Bienvenue dans votre espace Distrium. Vos opérations et vos indicateurs de gestion, réunis au même endroit.</p>
          </div>
        </section>

        <section className="flex min-h-0 shrink-0 items-center justify-center px-4 pt-2 pb-4 sm:px-10 lg:py-4">
          <div className="login-card w-full max-w-[430px] rounded-[22px] bg-layer p-7 text-ink shadow-[0_30px_80px_-20px_rgb(0_0_0/0.55),0_0_0_1px_rgb(255_255_255/0.06)] sm:p-9">
            <h2 className="text-[1.75rem] font-semibold tracking-[-0.035em]">Votre espace professionnel</h2>
            <p className="mt-1.5 text-ink-3">Accès réservé aux utilisateurs autorisés.</p>
            <div className="mt-7"><LoginForm signedIn={signedIn} /></div>
            <p className="mt-8 border-t border-line pt-5 text-[0.86rem] text-ink-3">Mot de passe oublié ? Contactez l&apos;administrateur de votre entreprise pour le réinitialiser.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
