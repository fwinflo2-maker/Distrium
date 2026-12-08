import type { Role } from "@prisma/client";
import { formatDate } from "@/lib/money";
import { isReadOnly } from "@/lib/subscription";
import { tenantAccess } from "@/lib/services/subscription";

/** Avertissements avant l'échéance, puis pendant le délai accordé avant le verrouillage. */
export default async function SubscriptionBanner({ tid, role }: { tid: string; role: Role }) {
  const { tenant, settings, phase, daysLeft, lockAt } = await tenantAccess(tid);
  if (!tenant) return null;
  const what = tenant.isTrial ? "période d'essai" : "abonnement";
  const contact = settings.supportPhone ? ` Contactez Distrium au ${settings.supportPhone}.` : " Contactez Distrium.";
  if (phase === "grace" && lockAt) {
    const hour = lockAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Brazzaville" });
    return (
      <p role="alert" className="bg-danger px-5 py-3 text-[0.95rem] font-medium text-white">
        Votre {what} est arrivé{tenant.isTrial ? "e" : ""} à échéance. Le compte sera verrouillé le {lockAt.toLocaleDateString("fr-FR", { timeZone: "Africa/Brazzaville" })} à {hour} sans paiement.{contact}
      </p>
    );
  }
  if (isReadOnly(tenant)) return <p role="alert" className="border-b border-warning-line bg-warning-soft px-5 py-2.5 text-[0.92rem] text-warning">Le compte est en lecture seule. Vos données sont conservées.{contact}</p>;
  // Les administrateurs et gérants sont prévenus tôt ; toute l'équipe les trois derniers jours.
  if (phase !== "warning" || daysLeft === null || !tenant.subscriptionEndsAt || (daysLeft > 3 && !["ADMIN", "MANAGER"].includes(role))) return null;
  return (
    <p role="alert" className={`border-b px-5 py-2.5 text-[0.92rem] ${daysLeft <= 3 ? "border-danger bg-danger-soft text-danger" : "border-warning-line bg-warning-soft text-warning"}`}>
      Votre {what} se termine le {formatDate(tenant.subscriptionEndsAt)} ({daysLeft > 1 ? `dans ${daysLeft} jours` : "aujourd'hui"}).{contact}
    </p>
  );
}
