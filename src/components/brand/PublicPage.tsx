import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/shell/Logo";

export const LEGAL_LINKS = [
  { href: "/contact", label: "Contact" },
  { href: "/mentions-legales", label: "Mentions légales" },
  { href: "/confidentialite", label: "Politique de confidentialité" },
] as const;

export function LegalNav() {
  return (
    <nav aria-label="Informations" className="flex flex-wrap gap-x-5 gap-y-2">
      {LEGAL_LINKS.map((l) => <Link key={l.href} href={l.href} className="underline-offset-4 hover:text-white hover:underline">{l.label}</Link>)}
    </nav>
  );
}

/** Gabarit des pages publiques : en-tête, contenu lisible, pied de page. */
export default function PublicPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col overflow-y-auto bg-layer text-ink">
      <header className="bg-side">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
          <Link href="/" aria-label="Accueil Distrium"><Logo dark /></Link>
          <Link href="/" className="text-[0.92rem] text-side-ink underline-offset-4 hover:text-white hover:underline">Retour à l&apos;accueil</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="text-[clamp(1.9rem,5vw,2.6rem)] font-semibold tracking-[-0.04em]">{title}</h1>
        <div className="mt-8 space-y-8 leading-relaxed text-ink-2 [&_a]:font-medium [&_a]:text-brand [&_a]:underline [&_h2]:mb-2 [&_h2]:text-[1.15rem] [&_h2]:font-semibold [&_h2]:text-ink [&_li]:mt-1.5 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5">{children}</div>
      </main>
      <footer className="shrink-0 bg-[#0b1c14] text-[0.86rem] text-side-ink-2">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-6 py-6">
          <LegalNav />
          <span>© 2026 Distrium. Tous droits réservés. Une solution NEXUS TECHNOLOGIES CORP.</span>
        </div>
      </footer>
    </div>
  );
}
