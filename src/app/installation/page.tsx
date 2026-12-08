import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { Logo } from "@/components/shell/Logo";
import Wizard from "./Wizard";

export const metadata: Metadata = { title: "Installation" };

export default async function InstallationPage() {
  const s = await requireSession();
  const tenant = await prisma.tenant.findUnique({ where: { id: s.tid } });
  if (!tenant || tenant.setupCompleted) redirect("/tableau-de-bord");
  return (
    <main className="min-h-dvh bg-canvas px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex items-center justify-between gap-4">
          <Logo />
          <a href="/deconnexion" className="btn btn-ghost !min-h-10">Se déconnecter</a>
        </div>
        {s.role === "ADMIN" ? <Wizard adminName={s.name} companyName={tenant.name} /> : (
          <div className="mx-auto max-w-lg rounded-[var(--radius-sheet)] bg-layer p-10 text-center shadow-[var(--shadow-sheet)]">
            <h1 className="text-[1.6rem] font-semibold tracking-[-0.03em]">Installation en cours</h1>
            <p className="mt-3 text-ink-3">L&apos;administrateur de votre entreprise doit terminer l&apos;assistant d&apos;installation avant que vous puissiez utiliser Distrium.</p>
          </div>
        )}
      </div>
    </main>
  );
}
