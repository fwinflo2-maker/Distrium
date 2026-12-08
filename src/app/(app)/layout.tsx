import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { can } from "@/lib/permissions";
import { alertsFor } from "@/lib/services/alerts";
import SubscriptionBanner from "@/components/shell/SubscriptionBanner";
import { NAV } from "@/components/shell/nav";
import Sidebar from "@/components/shell/Sidebar";
import Topbar from "@/components/shell/Topbar";
import Shortcuts from "@/components/shell/Shortcuts";
import ConnectionGuard from "@/components/shell/ConnectionGuard";
import ScrollReset from "@/components/shell/ScrollReset";
import { Suspense } from "react";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const [tenant, depot, cash, alerts] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: s.tid }, include: { company: true } }),
    s.depotId ? prisma.depot.findFirst({ where: { id: s.depotId, tenantId: s.tid } }) : null,
    ["ADMIN", "MANAGER", "CASHIER"].includes(s.role)
      ? prisma.cashSession.findFirst({ where: { tenantId: s.tid, closedAt: null, ...(s.depotId ? { depotId: s.depotId } : {}) } })
      : undefined,
    alertsFor(s),
  ]);
  // Assistant de première installation (§ 9.1) tant que l'entreprise n'est pas configurée
  if (tenant && !tenant.setupCompleted) redirect("/installation");
  const date = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Brazzaville" });
  // RG-RIS-07 : module désactivé, menu masqué
  const items = NAV.filter((i) => can(s.role, i.area) && (i.area !== "rebates" || tenant?.company?.rebatesEnabled));
  return (
    <div className="flex h-dvh overflow-hidden bg-canvas">
      <Sidebar items={items} company={tenant?.company?.shortName ?? tenant?.name ?? ""} />
      {/* La feuille de travail : seule zone qui défile, posée sur le fond givré */}
      <div className="min-w-0 flex-1 py-2 pr-2">
        <div className="flex h-full flex-col overflow-hidden rounded-[var(--radius-sheet)] bg-layer shadow-[var(--shadow-sheet)]">
          <Topbar name={s.name} role={s.role} depot={s.allDepots && !s.depotId ? "Tous les dépôts" : depot?.name ?? "—"} cashOpen={cash === undefined ? null : !!cash} date={date} alerts={alerts} />
          <SubscriptionBanner tid={s.tid} role={s.role} />
          <main id="work" className="flex-1 overflow-y-auto">
            <div className="mx-auto max-w-[1440px] px-5 pb-12 pt-7 lg:px-10">{children}</div>
          </main>
        </div>
      </div>
      <Shortcuts />
      <ConnectionGuard />
      <Suspense><ScrollReset /></Suspense>
    </div>
  );
}
