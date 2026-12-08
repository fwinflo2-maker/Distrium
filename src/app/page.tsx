import type { Metadata } from "next";
import Link from "next/link";
import { readSession } from "@/lib/session";
import { contactLinks } from "@/lib/contact";
import { platformSettings } from "@/lib/services/subscription";
import { LegalNav } from "@/components/brand/PublicPage";
import { Logo } from "@/components/shell/Logo";
import CasierAnime from "@/components/brand/CasierAnime";
import Bubbles from "@/components/brand/Bubbles";
import AccesEditeur from "@/components/brand/AccesEditeur";
import Reveal from "@/components/landing/Reveal";

export const metadata: Metadata = {
  title: { absolute: "Distrium | Gestion et pilotage des dépôts de boissons" },
  description: "Gérez vos ventes, stocks, casiers consignés, crédits clients et caisses avec Distrium. Une plateforme professionnelle pour piloter un ou plusieurs dépôts de boissons.",
};

const FEED = [
  ["VTE-D01-2026-001286", "Bar La Détente", "5 casiers Castel 65 cl", "Payé"],
  ["RET-D01-2026-000412", "Alimentation Bénédiction", "15 vides rendus", "Solde 3 casiers"],
  ["ACH-D01-2026-000053", "Brasco", "100 casiers reçus, 40 vides rendus", "Échéance 21/12"],
  ["PAI-D02-2026-000918", "Bar Ebina", "Mobile Money MTN", "250 000 F"],
  ["INV-D01-2026-000001", "Dépôt Poto-Poto", "Inventaire validé", "Écart −2 packs"],
  ["CES-D01-2026-000027", "Vers Bacongo", "60 casiers 33 Export", "Réception en attente"],
];

// Les trois points de contrôle d'un dépôt.
const LEAKS = [
  ["Emballages consignés", "Sachez précisément combien de casiers sont chez vos clients, combien sont revenus et combien restent à récupérer."],
  ["Crédits clients", "Identifiez les factures impayées, les échéances et les clients qui approchent de leur plafond de crédit."],
  ["Caisse et écarts", "Chaque encaissement est justifié. Chaque différence peut être expliquée et suivie."],
];

const FLOW = [
  ["ACH", "Réception fournisseur", "Quantités reçues et commandées rapprochées, vides rendus et prix d'achat à jour."],
  ["STK", "Gestion du stock", "Dépôt, frigo et commandes en cours, avec seuils d'alerte et jours de couverture."],
  ["VTE", "Vente au comptoir", "Une vente fluide, le tarif adapté à chaque client et le crédit sous contrôle."],
  ["PAI", "Encaissement", "Espèces, Mobile Money, chèque ou virement, imputés aux factures les plus anciennes."],
  ["RET", "Retour des emballages", "Bons et cassés distingués, caution restituée en espèces, en avoir ou sur la dette."],
];

const MODULES = [
  ["Ventes et facturation", "Une vente fluide, des tarifs adaptés à vos clients et des documents commerciaux clairement suivis.", "Caissier · Commercial"],
  ["Emballages consignés", "Casiers prêtés, retours, bons et cassés : les soldes par client et par type d'emballage.", "Magasinier · Livreur"],
  ["Caisse et trésorerie", "Encaissements, dépenses, clôtures et versements : une vision précise de vos mouvements financiers.", "Caissier · Gérant"],
  ["Stocks et inventaires", "Maîtrisez les entrées, sorties, transferts et inventaires, avec une traçabilité des mouvements.", "Magasinier · Gérant"],
  ["Achats et fournisseurs", "Organisez les commandes, les réceptions, les règlements et les échéances de vos fournisseurs.", "Gérant · Comptable"],
  ["Pilotage multi-dépôts", "Supervisez et comparez vos dépôts depuis une vue centrale, chacun gardant sa gestion distincte.", "Administrateur"],
];

const FIELD = [
  ["Continuité des opérations", "Réseau coupé : la saisie reste à l'écran. L'application livreur enregistre hors ligne, puis synchronise."],
  ["Traçabilité", "Chaque opération est associée à son auteur et à son contexte, pour faciliter le suivi et les contrôles."],
  ["Une gestion adaptée à votre marché", "FCFA, Mobile Money, cautions, TVA, accises et documents commerciaux adaptés à votre activité."],
];

export default async function LandingPage() {
  const session = await readSession();
  // Coordonnées saisies dans la console éditeur : sans elles, pas de bouton de démonstration.
  const demo = session ? null : contactLinks(await platformSettings()).demo;
  const cta = session ? { href: "/tableau-de-bord", label: "Ouvrir mon tableau de bord" } : { href: "/connexion", label: "Accéder à mon espace" };
  return (
    <div className="bg-layer text-ink">
      {/* ───── En-tête + héros ───── */}
      <header className="relative isolate overflow-hidden bg-side text-side-ink">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(55%_60%_at_72%_45%,#21603f_0%,#153a28_45%,#0c2017_100%)]" />
        <Bubbles className="absolute inset-0 -z-10 h-full w-full" density={1.2} />
        <nav className="mx-auto flex max-w-[1240px] items-center justify-between px-6 py-5 sm:px-10">
          <AccesEditeur><Logo dark /></AccesEditeur>
          <div className="hidden items-center gap-8 text-[0.94rem] md:flex">
            <a href="#flux" className="hover:text-white">Comment ça marche</a>
            <a href="#modules" className="hover:text-white">Fonctionnalités</a>
            <a href="#terrain" className="hover:text-white">Pourquoi Distrium</a>
          </div>
          <Link href={cta.href} className="rounded-full bg-white/10 px-4 py-2 text-[0.92rem] font-medium text-white ring-1 ring-white/15 backdrop-blur transition hover:bg-white/20 whitespace-nowrap"><span className="sm:hidden">{session ? "Mon espace" : "Connexion"}</span><span className="hidden sm:inline">{cta.label}</span></Link>
        </nav>

        <div className="mx-auto grid max-w-[1240px] items-center gap-4 px-6 pb-10 pt-6 sm:px-10 lg:grid-cols-[6fr_6fr] lg:pb-20 lg:pt-10">
          <div className="relative z-10">
            <h1 className="text-[clamp(2.45rem,4.9vw,4.4rem)] font-medium leading-[1] tracking-[-0.055em] text-white">
              <span className="hero-line">Votre activité,</span>
              <span className="hero-line">gérée à la hauteur</span>
              <span className="hero-line text-[#d6b77d]">de vos ambitions.</span>
            </h1>
            <div className="hero-after">
              <p className="mt-7 max-w-[34rem] text-[1.1rem] leading-relaxed text-side-ink">
                Centralisez vos ventes, vos stocks, vos casiers consignés, vos crédits clients et votre trésorerie. Pilotez chaque opération avec précision, depuis un seul espace.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                {demo
                  ? <a href={demo} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full bg-[#d6b77d] px-6 font-semibold text-[#10291e] shadow-[0_10px_30px_-10px_rgb(214_183_125/0.7)] transition hover:bg-[#e3c792]">Demander une démonstration</a>
                  : <Link href={cta.href} className="inline-flex min-h-12 items-center rounded-full bg-[#d6b77d] px-6 font-semibold text-[#10291e] shadow-[0_10px_30px_-10px_rgb(214_183_125/0.7)] transition hover:bg-[#e3c792]">{cta.label}</Link>}
                <a href="#flux" className="inline-flex min-h-12 items-center rounded-full px-6 font-medium text-white ring-1 ring-white/25 transition hover:bg-white/10">{demo ? "Voir en action" : "Découvrir en action"}</a>
              </div>
            </div>
          </div>
          <div className="relative h-[340px] sm:h-[440px] lg:h-[560px]">
            <CasierAnime className="absolute inset-0" />
          </div>
        </div>

        {/* Fil des derniers documents : ce que le logiciel produit, en continu */}
        <div className="relative border-t border-white/10 bg-black/15 py-3.5 text-[0.88rem]" aria-label="Exemples de documents">
          <div className="flex w-max ticker">
            {[...FEED, ...FEED].map(([n, who, what, st], i) => (
              <span key={i} className="flex items-center gap-3 px-7 whitespace-nowrap">
                <span className="font-mono text-[0.8rem] text-[#d6b77d]">{n}</span>
                <span className="text-white">{who}</span>
                <span className="text-side-ink-2">{what}</span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[0.78rem] text-white">{st}</span>
              </span>
            ))}
          </div>
        </div>
      </header>

      <main>
        <section aria-labelledby="fuites" className="mx-auto max-w-[1240px] px-6 pt-24 sm:px-10">
          <Reveal><h2 id="fuites" className="max-w-3xl text-[clamp(2rem,3.6vw,3rem)] font-medium leading-[1.05] tracking-[-0.045em]">On ne pilote bien que ce que l&apos;on voit clairement.</h2></Reveal>
          <ul className="mt-12 grid gap-8 md:grid-cols-3">
            {LEAKS.map(([quote, answer], i) => (
              <Reveal as="li" key={quote} delay={i * 0.1} className="border-t-2 border-brand pt-5">
                <p className="text-[1.3rem] font-medium leading-snug tracking-[-0.025em]">{quote}</p>
                <p className="mt-3 text-ink-2">{answer}</p>
              </Reveal>
            ))}
          </ul>
        </section>
        {/* ───── Parcours : séquence réelle, numérotée ───── */}
        <section id="flux" className="mx-auto max-w-[1240px] scroll-mt-6 px-6 py-24 sm:px-10">
          <Reveal className="max-w-2xl">
            <h2 className="text-[clamp(2rem,3.6vw,3rem)] font-medium leading-[1.05] tracking-[-0.045em]">De la réception à la consigne, tout est suivi.</h2>
            <p className="mt-4 text-[1.05rem] text-ink-2">Une opération enregistrée, des informations actualisées : stock, caisse et soldes d&apos;emballages progressent ensemble, sans double saisie.</p>
          </Reveal>
          <div className="relative mt-16">
            <svg aria-hidden className="absolute left-0 right-0 top-[22px] hidden h-2 w-full lg:block" preserveAspectRatio="none" viewBox="0 0 100 2">
              <line x1="2" y1="1" x2="98" y2="1" stroke="#155238" strokeWidth="0.25" vectorEffect="non-scaling-stroke" className="flow-line" style={{ strokeWidth: 2 }} />
            </svg>
            <ol className="grid gap-10 lg:grid-cols-5 lg:gap-6">
              {FLOW.map(([code, title, text], i) => (
                <Reveal as="li" key={code} delay={i * 0.1} className="relative">
                  <span className="relative z-10 grid h-11 w-11 place-items-center rounded-full bg-brand text-[0.95rem] font-semibold text-white ring-[6px] ring-layer">{i + 1}</span>
                  <h3 className="mt-5 text-[1.12rem] font-semibold tracking-[-0.02em]">{title}</h3>
                  <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-2">{text}</p>
                  <span className="mt-3 inline-block font-mono text-[0.78rem] text-brand">{code}-D01-2026-…</span>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* ───── Modules ───── */}
        <section id="modules" className="scroll-mt-6 bg-canvas">
          <div className="mx-auto grid max-w-[1240px] gap-12 px-6 py-24 sm:px-10 lg:grid-cols-[4fr_8fr]">
            <Reveal className="lg:sticky lg:top-10 lg:self-start">
              <h2 className="text-[clamp(2rem,3.6vw,3rem)] font-medium leading-[1.05] tracking-[-0.045em]">Des rôles clairs. Une vision d&apos;ensemble.</h2>
              <p className="mt-4 text-[1.05rem] text-ink-2">Chaque collaborateur intervient dans son périmètre ; le responsable conserve la visibilité et les validations nécessaires.</p>
            </Reveal>
            <ul className="divide-y divide-line-strong border-y border-line-strong">
              {MODULES.map(([name, text, who], i) => (
                <Reveal as="li" key={name} delay={(i % 3) * 0.08} className="group grid gap-2 py-7 sm:grid-cols-[1fr_auto] sm:gap-8">
                  <div>
                    <h3 className="text-[1.3rem] font-medium tracking-[-0.03em] transition-colors group-hover:text-brand">{name}</h3>
                    <p className="mt-2 max-w-xl text-ink-2">{text}</p>
                  </div>
                  <span className="text-[0.88rem] text-ink-3 sm:pt-2 sm:text-right">{who}</span>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>

        {/* ───── Sur le terrain : le ticket ───── */}
        <section id="terrain" className="mx-auto grid max-w-[1240px] scroll-mt-6 items-center gap-16 px-6 py-24 sm:px-10 lg:grid-cols-2">
          <Reveal className="flex justify-center">
            <figure className="w-[300px] -rotate-2 rounded-[6px] bg-white px-6 pb-8 pt-7 font-mono text-[0.78rem] text-[#222] shadow-[0_40px_70px_-30px_rgb(16_41_30/0.45),0_0_0_1px_rgb(0_0_0/0.05)] [mask-image:linear-gradient(#000,#000_96%,transparent)]">
              <div className="text-center"><div className="text-[0.95rem] font-bold tracking-wide">BOISSONS DU FLEUVE</div><div>Dépôt Poto-Poto · Brazzaville</div><div className="mt-2">VTE-D01-2026-001286</div><div>07/12/2026 · 10:42 · Caisse 1</div></div>
              <div className="my-3 border-t border-dashed border-[#999]" />
              {[["Castel 65 cl", "5 × 10 500", "52 500"], ["Coca-Cola 30 cl", "2 × 6 800", "13 600"], ["Casier 12 × 65 cl", "5 prêtés", "0"]].map(([a, q, t]) => (
                <div key={a} className="mb-1.5"><div>{a}</div><div className="flex justify-between text-[#555]"><span>{q}</span><span>{t}</span></div></div>
              ))}
              <div className="my-3 border-t border-dashed border-[#999]" />
              <div className="flex justify-between font-bold"><span>TOTAL TTC</span><span>66 100 F</span></div>
              <div className="flex justify-between"><span>Espèces</span><span>70 000 F</span></div>
              <div className="flex justify-between"><span>Rendu</span><span>3 900 F</span></div>
              <p className="mt-3 text-[0.7rem] leading-snug">Soixante-six mille cent francs CFA</p>
              <div className="mt-4 text-center">Merci de rapporter vos vides</div>
            </figure>
          </Reveal>
          <div>
            <Reveal><h2 className="text-[clamp(2rem,3.6vw,3rem)] font-medium leading-[1.05] tracking-[-0.045em]">Conçu pour les réalités du terrain.</h2></Reveal>
            <dl className="mt-10 space-y-7">
              {FIELD.map(([t, d], i) => (
                <Reveal key={t} delay={0.1 + i * 0.1}>
                  <dt className="text-[1.1rem] font-semibold tracking-[-0.02em]">{t}</dt>
                  <dd className="mt-1.5 text-ink-2">{d}</dd>
                </Reveal>
              ))}
            </dl>
          </div>
        </section>

        {/* ───── Appel final ───── */}
        <section className="relative isolate overflow-hidden bg-side text-side-ink">
          <Bubbles className="absolute inset-0 -z-10 h-full w-full" density={0.8} tone="brass" />
          <Reveal className="mx-auto flex max-w-[1240px] flex-col items-start gap-8 px-6 py-24 sm:px-10 lg:flex-row lg:items-end lg:justify-between">
            <h2 className="max-w-2xl text-[clamp(2.2rem,4.4vw,3.8rem)] font-medium leading-[1] tracking-[-0.05em] text-white">Ne gérez plus seulement votre dépôt. Pilotez-le.</h2>
            {demo ? (
              <div className="flex shrink-0 flex-col items-start gap-3">
                <a href={demo} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full bg-[#d6b77d] px-7 font-semibold whitespace-nowrap text-[#10291e] transition hover:bg-[#e3c792]">Demander une démonstration</a>
                <p className="text-[0.92rem]">Déjà utilisateur ? <Link href={cta.href} className="text-white underline underline-offset-4">Accédez à votre espace</Link></p>
              </div>
            ) : <Link href={cta.href} className="inline-flex min-h-12 items-center rounded-full bg-[#d6b77d] px-7 font-semibold text-[#10291e] transition hover:bg-[#e3c792]">{cta.label}</Link>}
          </Reveal>
        </section>
      </main>

      <footer className="bg-[#0b1c14] text-[0.86rem] text-side-ink-2">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-3 px-6 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-10">
          <Logo dark compact />
          <LegalNav />
          <span>© 2026 Distrium. Tous droits réservés. Une solution NEXUS TECHNOLOGIES CORP.</span>
        </div>
      </footer>
    </div>
  );
}
