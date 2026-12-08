import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requirePlatform } from "@/lib/platform";
import { formatDate } from "@/lib/money";
import { accessOf, isReadOnly, type Access } from "@/lib/subscription";
import { platformSettings } from "@/lib/services/subscription";
import { ROLE_LABEL } from "@/lib/permissions";
import { AccountForm, CompanyForm, GrantForm, LockForm, OwnPasswordForm, PaymentForm, ResetForm, SubscriptionForm } from "./Forms";
import Header from "./Header";

export const metadata: Metadata = { title: "Console superadmin", robots: { index: false } };
export const dynamic = "force-dynamic";

const METHOD: Record<string, string> = { cash: "Espèces", mobile_money: "Mobile Money", transfer: "Virement", cheque: "Chèque" };
const RANK = { grace: 0, locked: 1, warning: 2, active: 3 };

function badge(t: { isTrial: boolean; status: string; subscriptionEndsAt: Date | null }, a: Access) {
  if (a.phase === "locked") return { label: "Verrouillé", tone: "bg-danger-soft text-danger" };
  if (a.phase === "grace") return { label: "Échu, délai en cours", tone: "bg-danger-soft text-danger" };
  if (isReadOnly(t)) return { label: "Lecture seule", tone: "bg-warning-soft text-warning" };
  if (a.phase === "warning") return { label: `${t.isTrial ? "Essai : " : ""}${a.daysLeft} jour(s) restant(s)`, tone: "bg-warning-soft text-warning" };
  return { label: t.isTrial ? "Essai" : "Actif", tone: "bg-success-soft text-success" };
}

export default async function PlatformPage() {
  await requirePlatform();
  // Seules les données d'abonnement : la console ne lit rien des affaires des entreprises.
  const [tenants, plans, settings] = await Promise.all([
    prisma.tenant.findMany({ orderBy: { createdAt: "asc" }, include: { subscriptions: { orderBy: { createdAt: "desc" }, take: 12 }, users: { orderBy: [{ role: "asc" }, { login: "asc" }], select: { id: true, login: true, name: true, role: true, active: true } }, _count: { select: { users: { where: { active: true } }, depots: { where: { active: true, isVehicle: false } } } } } }),
    prisma.plan.findMany({ where: { active: true }, orderBy: { monthlyPrice: "asc" } }),
    platformSettings(),
  ]);
  const rows = tenants.map((t) => ({ t, a: accessOf(t, settings) })).sort((x, y) => RANK[x.a.phase] - RANK[y.a.phase]);
  const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <Header title="Entreprises clientes" here="companies" />
      {rows.length > 0 && <p className="mb-4 text-ink-2">{rows.length} entreprise(s) : {count((r) => r.t.isTrial && r.a.phase !== "locked")} en essai, {count((r) => r.a.phase === "warning" || r.a.phase === "grace")} à relancer, {count((r) => r.a.phase === "locked")} verrouillée(s).</p>}
      <div className="space-y-4">
        {rows.map(({ t, a }) => {
          const state = badge(t, a);
          const phone = t.contactPhone?.replace(/\D/g, "");
          const reminder = `Bonjour, ${t.isTrial ? "la période d'essai" : "l'abonnement"} Distrium de ${t.name} ${a.daysLeft !== null && a.daysLeft <= 0 ? "est arrivé à échéance" : "se termine"}${t.subscriptionEndsAt ? ` le ${formatDate(t.subscriptionEndsAt)}` : ""}. ${settings.paymentInstructions ?? "Merci de régulariser pour garder l'accès."}`;
          return (
            <section key={t.id} className="panel p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">{t.name} <span className="font-mono text-[0.85rem] text-ink-3">{t.code}</span></h2>
                <span className={`pill ${state.tone}`}>{state.label}</span>
              </div>
              <p className="mt-1 text-[0.86rem] text-ink-3">
                {t.subscriptionEndsAt ? `Échéance : ${formatDate(t.subscriptionEndsAt)}. ` : "Sans échéance. "}
                {t._count.depots}/{t.maxDepots} dépôt(s), {t._count.users}/{t.maxUsers} utilisateur(s), créée le {formatDate(t.createdAt)}.
                {t.status === "SUSPENDED" && t.lockReason ? ` Motif : ${t.lockReason}.` : ""}
              </p>
              {phone && a.phase !== "active" && <a className="btn btn-ghost !px-0" href={`https://wa.me/${phone}?text=${encodeURIComponent(reminder)}`} target="_blank" rel="noreferrer">Relancer sur WhatsApp</a>}
              <details className="mt-3 border-t border-line pt-3" open={a.phase === "grace"}>
                <summary className="cursor-pointer font-medium">Abonnement et paiements</summary>
                <div className="mt-4 space-y-6">
                  <PaymentForm tenantId={t.id} plans={plans} current={t.plan} />
                  <GrantForm tenantId={t.id} trial={t.isTrial} />
                  <LockForm key={t.status} tenantId={t.id} locked={t.status === "SUSPENDED"} />
                  {t.subscriptions.length > 0 && (
                    <div>
                      <h3 className="mb-2 font-medium">Paiements reçus</h3>
                      <ul className="divide-y divide-line text-[0.9rem]">
                        {t.subscriptions.map((p) => <li key={p.id} className="py-2">{formatDate(p.createdAt)} : <b className="num">{new Intl.NumberFormat("fr-FR").format(p.amount)} F CFA</b>, {METHOD[p.method] ?? p.method}{p.reference ? ` (${p.reference})` : ""}{p.months ? `, ${p.months} mois` : ""}, jusqu&apos;au {formatDate(p.periodEnd)}</li>)}
                      </ul>
                    </div>
                  )}
                  <details>
                    <summary className="cursor-pointer text-[0.92rem]">Modifier à la main (statut, échéance, limites)</summary>
                    <div className="mt-3"><SubscriptionForm key={`${t.status}-${t.subscriptionEndsAt?.getTime()}-${t.isTrial}`} t={{ id: t.id, status: t.status, maxDepots: t.maxDepots, maxUsers: t.maxUsers, endsAt: t.subscriptionEndsAt?.toISOString().slice(0, 10) ?? "", isTrial: t.isTrial, contactPhone: t.contactPhone ?? "" }} /></div>
                  </details>
                </div>
              </details>
              <details className="mt-3 border-t border-line pt-3">
                <summary className="cursor-pointer font-medium">Comptes ({t.users.length})</summary>
                <ul className="mt-3 divide-y divide-line">
                  {t.users.map((u) => (
                    <li key={u.id} className="py-2">
                      <details>
                        <summary className="cursor-pointer text-[0.92rem]"><span className="font-mono">{u.login}</span> : {u.name}, {ROLE_LABEL[u.role]}{u.active ? "" : " (désactivé)"}</summary>
                        <ResetForm userId={u.id} login={u.login} />
                      </details>
                    </li>
                  ))}
                </ul>
                <div className="mt-4"><h3 className="mb-3 font-medium">Ajouter un compte</h3><AccountForm tenantId={t.id} /></div>
              </details>
            </section>
          );
        })}
        <section className="panel p-5"><h2 className="mb-4 font-semibold">Ouvrir une nouvelle entreprise</h2><CompanyForm plans={plans} trialDays={settings.trialDays} /></section>
        <section className="panel p-5"><h2 className="mb-4 font-semibold">Mon compte superadmin</h2><OwnPasswordForm /></section>
      </div>
    </main>
  );
}
