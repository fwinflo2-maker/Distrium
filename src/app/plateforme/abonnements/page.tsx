import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requirePlatform } from "@/lib/platform";
import { platformSettings } from "@/lib/services/subscription";
import { PlanForm, SettingsForm } from "../Forms";
import Header from "../Header";

export const metadata: Metadata = { title: "Réglages des abonnements", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SubscriptionSettingsPage() {
  await requirePlatform();
  const [v, plans] = await Promise.all([platformSettings(), prisma.plan.findMany({ orderBy: { monthlyPrice: "asc" } })]);
  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <Header title="Abonnements" here="settings" />
      <div className="space-y-4">
        <section className="panel p-5">
          <h2 className="mb-1 font-semibold">Essai, messages et verrouillage</h2>
          <p className="mb-4 text-[0.9rem] text-ink-2">Le client voit un message avant l&apos;échéance, garde l&apos;accès pendant le délai avec un avertissement, puis son compte est verrouillé automatiquement.</p>
          <SettingsForm v={{ trialDays: v.trialDays, warnDays: v.warnDays, graceHours: v.graceHours, paymentInstructions: v.paymentInstructions ?? "", supportPhone: v.supportPhone ?? "" }} />
        </section>
        <section className="panel p-5">
          <h2 className="mb-4 font-semibold">Formules</h2>
          <div className="space-y-5 divide-y divide-line">
            {plans.map((p) => <div key={p.id} className="pt-4 first:pt-0"><PlanForm plan={p} /></div>)}
            <div className="pt-4 first:pt-0"><h3 className="mb-3 font-medium">Nouvelle formule</h3><PlanForm key={plans.length} /></div>
          </div>
        </section>
      </div>
    </main>
  );
}
