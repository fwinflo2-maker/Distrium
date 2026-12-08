import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui/list";

export const metadata: Metadata = { title: "Sauvegardes" };

export default async function BackupsPage() {
  const ctx = await pageCtx("settings", "settings.read");
  const canExport = ctx.has("data.export");
  const [exports, users] = await Promise.all([
    ctx.db.auditLog.findMany({ where: { action: "export" }, orderBy: { createdAt: "desc" }, take: 20 }),
    ctx.db.user.findMany({ select: { id: true, name: true } }),
  ]);
  return (
    <>
      <PageHeader title="Sauvegardes" parent={{ label: "Paramètres" }} />
      <Card title="Sauvegarde automatique" sub="Assurée par l'hébergement : copie quotidienne de la base, conservée 30 jours.">
        <p className="text-[0.94rem] text-ink-2">Vous n&apos;avez rien à faire. En cas de besoin de restauration, contactez le support Distrium en indiquant la date souhaitée.</p>
      </Card>
      <Card title="Export complet des données" sub="Un fichier Excel avec une feuille par type de données : catalogue, clients, ventes, achats, paiements, caisse, stock, ristournes."
        actions={canExport ? <a href="/api/export" className="btn btn-primary" download>Télécharger l&apos;export Excel</a> : undefined}>
        {!canExport && <p className="mb-4 text-[0.92rem] text-ink-3">Seul l&apos;administrateur peut lancer un export complet.</p>}
        <h3 className="text-[0.9rem] font-medium text-ink-2">Historique des exports</h3>
        {exports.length === 0 ? <p className="mt-2 text-[0.92rem] text-ink-3">Aucun export pour l&apos;instant.</p> : (
          <ul className="mt-2 divide-y divide-line text-[0.92rem]">
            {exports.map((e) => {
              const a = (e.after ?? {}) as { rows?: number; bytes?: number };
              return (
                <li key={e.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                  <span>{e.createdAt.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })} · {users.find((u) => u.id === e.userId)?.name ?? "—"}</span>
                  <span className="num text-ink-3">{a.rows?.toLocaleString("fr-FR") ?? "—"} lignes · {a.bytes ? `${Math.max(1, Math.round(a.bytes / 1024)).toLocaleString("fr-FR")} Ko` : "—"}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
