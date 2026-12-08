import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { pageCtx } from "@/lib/auth";
import { DataTable, Filters, PageHeader, listParams, one, type Column, type SP } from "@/components/ui/list";

export const metadata: Metadata = { title: "Journal d'activité" };

const ACTIONS: Record<string, string> = {
  login: "Connexion", login_failed: "Échec de connexion", logout: "Déconnexion", create: "Création", update: "Modification", validate: "Validation",
  cancel: "Annulation", status_change: "Changement de statut", setting_change: "Paramètre modifié", credit_limit_change: "Plafond de crédit modifié",
  price_change: "Prix modifié", export: "Export des données", user_reset: "Mot de passe réinitialisé", user_deactivate: "Compte désactivé",
  user_activate: "Compte réactivé", user_unlock: "Compte débloqué", setup: "Installation",
};
const ENTITIES: Record<string, string> = {
  Article: "Article", Category: "Catégorie", Packaging: "Emballage", Supplier: "Fournisseur", Customer: "Client", CustomerType: "Type de client",
  Company: "Entreprise", VatRate: "Taux de TVA", Tax: "Taxe", ExchangeRate: "Taux de change", Depot: "Dépôt", User: "Utilisateur", CustomRole: "Profil", Tenant: "Entreprise",
};

export default async function JournalPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("settings", "audit.read");
  const { page, skip, take, q } = listParams(sp, ["createdAt"] as const, "createdAt", "desc");
  const users = await ctx.db.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  const where: Prisma.AuditLogWhereInput = {
    ...(one(sp, "action") && { action: one(sp, "action") }),
    ...(one(sp, "utilisateur") && { userId: one(sp, "utilisateur") }),
    ...(one(sp, "objet") && { entity: one(sp, "objet") }),
    ...(q && { OR: [{ entityId: { contains: q } }, { ip: { contains: q } }] }),
  };
  const [rows, total] = await Promise.all([ctx.db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip, take }), ctx.db.auditLog.count({ where })]);
  const name = new Map(users.map((u) => [u.id, u.name]));
  type R = (typeof rows)[number];
  const summary = (r: R) => {
    const a = r.after as Record<string, unknown> | null;
    if (!a) return "";
    const label = a.name ?? a.code ?? a.legalName ?? a.login;
    if (label) return String(label);
    return Object.keys(a).filter((k) => k !== "settings").slice(0, 4).join(", ") || (a.settings ? `paramètres : ${Object.keys(a.settings as object).join(", ")}` : "");
  };
  const cols: Column<R>[] = [
    { key: "d", label: "Date", render: (r) => <span className="num whitespace-nowrap">{r.createdAt.toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span> },
    { key: "u", label: "Utilisateur", render: (r) => (r.userId ? name.get(r.userId) ?? "—" : "Système") },
    { key: "a", label: "Action", render: (r) => <span className={r.action === "login_failed" ? "text-danger" : ""}>{ACTIONS[r.action] ?? r.action}</span> },
    { key: "e", label: "Objet", render: (r) => (r.entity ? ENTITIES[r.entity] ?? r.entity : "—") },
    { key: "s", label: "Détail", className: "max-w-[24rem] truncate text-ink-2", render: summary },
    { key: "ip", label: "Adresse IP", render: (r) => <span className="font-mono text-[0.8rem] text-ink-3">{r.ip ?? "—"}</span> },
  ];
  return (
    <>
      <PageHeader title="Journal d'activité" parent={{ label: "Paramètres" }} sub="Connexions, créations, modifications et changements de paramètres, avec leur auteur." />
      <Filters sp={sp} placeholder="Identifiant d'objet ou adresse IP" selects={[
        { name: "action", label: "Action", options: Object.entries(ACTIONS).map(([value, label]) => ({ value, label })) },
        { name: "objet", label: "Objet", options: Object.entries(ENTITIES).filter(([k]) => k !== "Tenant").map(([value, label]) => ({ value, label })) },
        { name: "utilisateur", label: "Utilisateur", options: users.map((u) => ({ value: u.id, label: u.name })) },
      ]} />
      <DataTable rows={rows} columns={cols} sp={sp} base="/parametres/journal" total={total} page={page} empty="Aucune activité pour ces filtres." />
    </>
  );
}
