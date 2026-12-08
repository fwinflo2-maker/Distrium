import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/shell/Logo";
import { formatDate } from "@/lib/money";
import { readSession } from "@/lib/session";
import { tenantAccess } from "@/lib/services/subscription";
import { logout } from "../connexion/actions";

export const metadata: Metadata = { title: "Compte verrouillé", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LockedPage() {
  const s = await readSession();
  if (!s) redirect("/connexion");
  const { tenant, settings, phase } = await tenantAccess(s.tid);
  if (!tenant || phase !== "locked") redirect("/tableau-de-bord");
  const reason = tenant.status === "SUSPENDED"
    ? tenant.lockReason ?? "Distrium a verrouillé ce compte."
    : `${tenant.isTrial ? "La période d'essai" : "L'abonnement"} s'est terminé${tenant.isTrial ? "e" : ""} le ${formatDate(tenant.subscriptionEndsAt!)}.`;
  const phone = settings.supportPhone?.replace(/\D/g, "");
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-5 py-10">
      <div className="panel w-full max-w-lg p-7">
        <Logo compact />
        <h1 className="mt-6 text-[1.6rem] font-semibold tracking-[-0.02em]">Compte verrouillé</h1>
        <p className="mt-2 text-ink-2">{tenant.name} ({tenant.code}). {reason}</p>
        <p className="mt-3 text-ink-2">Vos données sont conservées. Le compte se rouvre dès que le paiement est enregistré.</p>
        {(settings.paymentInstructions || settings.supportPhone) && (
          <section className="mt-5 rounded-[var(--radius-ui)] bg-layer-2 p-4">
            <h2 className="font-medium">Pour régulariser</h2>
            {settings.paymentInstructions && <p className="mt-2 whitespace-pre-line text-[0.95rem]">{settings.paymentInstructions}</p>}
            {settings.supportPhone && <p className="mt-2 text-[0.95rem]">Distrium : <a className="font-medium underline" href={`tel:+${phone}`}>{settings.supportPhone}</a></p>}
          </section>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/tableau-de-bord" prefetch={false} className="btn btn-primary">J&apos;ai payé : vérifier</Link>
          <form action={logout}><button className="btn btn-ghost">Se déconnecter</button></form>
        </div>
      </div>
    </main>
  );
}
