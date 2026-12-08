import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/money";
import { RIGHTS, ROLE_LABEL, ROLE_RIGHTS, ROLES, type Right } from "@/lib/permissions";
import { ActionForm, Check, Input, RowAction, Section, Select } from "@/components/ui/form";
import { Card, Disclosure, PageHeader, Pill, ReadOnlyNote } from "@/components/ui/list";
import { saveCustomRole, saveUser, userAction } from "../actions";
import { settingsCtx } from "../ctx";

export const metadata: Metadata = { title: "Utilisateurs et profils" };

export default async function UsersPage() {
  const { canEdit, db, s } = await settingsCtx("users.read", "users.write");
  const [users, depots, roles, tenant] = await Promise.all([
    db.user.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }], include: { depot: true, customRole: true } }),
    db.depot.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
    db.customRole.findMany({ orderBy: { name: "asc" } }),
    prisma.tenant.findUnique({ where: { id: s.tid } }),
  ]);
  const activeCount = users.filter((u) => u.active).length;
  const roleOpts = ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }));
  const depotOpts = depots.map((d) => ({ value: d.id, label: d.name }));
  const customOpts = roles.map((r) => ({ value: r.id, label: `${r.name} (${ROLE_LABEL[r.baseRole]})` }));
  const now = new Date();

  const UserFields = ({ u }: { u?: (typeof users)[number] }) => (
    <Section title={u ? "Compte" : "Nouveau compte"} sub="Un utilisateur a un seul profil. L'administrateur, le gérant général et le comptable peuvent voir tous les dépôts.">
      <Input name="name" label="Nom complet" required defaultValue={u?.name} />
      <Input name="login" label="Identifiant de connexion" required defaultValue={u?.login} autoComplete="off" />
      <Select name="role" label="Profil" required defaultValue={u?.role ?? "CASHIER"} options={roleOpts} />
      <Select name="customRoleId" label="Profil personnalisé" defaultValue={u?.customRoleId} options={customOpts} placeholder="Aucun (droits du profil)" />
      <Select name="depotId" label="Dépôt" defaultValue={u?.depotId} options={depotOpts} placeholder="Choisir…" />
      <Input name="phone" label="Téléphone" type="tel" defaultValue={u?.phone} />
      <Check name="allDepots" label="Voit tous les dépôts" hint="Administrateur, gérant général ou comptable uniquement." defaultChecked={u?.allDepots} className="sm:col-span-2" />
      {!u && <Input name="password" label="Mot de passe initial" required type="text" autoComplete="new-password" hint="Au moins 8 caractères. Communiquez-le en main propre." className="sm:col-span-2" />}
    </Section>
  );

  return (
    <>
      <PageHeader title="Utilisateurs et profils" parent={{ label: "Paramètres" }} sub={tenant && `${activeCount} compte${activeCount > 1 ? "s" : ""} actif${activeCount > 1 ? "s" : ""} sur ${tenant.maxUsers} permis par votre abonnement.`} />
      {!canEdit && <ReadOnlyNote />}
      <Card title="Comptes">
        <div className="divide-y divide-line">
          {users.map((u) => {
            const locked = u.lockedUntil && u.lockedUntil > now;
            return (
              <Disclosure key={u.id} summary={
                <span className="flex flex-1 flex-wrap items-center justify-between gap-3">
                  <span className="flex items-center gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-layer-2 text-[0.75rem] font-semibold text-ink-2">{u.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</span>
                    <span><span className={`font-medium ${u.active ? "" : "text-ink-3"}`}>{u.name}</span> <span className="font-mono text-[0.82rem] text-ink-3">{u.login}</span></span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-[0.88rem] text-ink-3">
                    <span>{u.customRole?.name ?? ROLE_LABEL[u.role]}</span>
                    <span>·</span><span>{u.allDepots ? "Tous les dépôts" : u.depot?.name ?? "—"}</span>
                    {locked && <Pill tone="danger">Verrouillé</Pill>}
                    {!u.active && <Pill>Désactivé</Pill>}
                    {u.id === s.uid && <Pill tone="info">Vous</Pill>}
                  </span>
                </span>}>
                <ActionForm action={saveUser} readOnly={!canEdit} hidden={{ id: u.id }}><UserFields u={u} /></ActionForm>
                <p className="mt-3 text-[0.86rem] text-ink-3">Dernière connexion : {u.lastLoginAt ? `${formatDate(u.lastLoginAt)} à ${u.lastLoginAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : "jamais"}</p>
                {canEdit && (
                  <div className="mt-4 flex flex-wrap items-end gap-3 rounded-[var(--radius-ui)] bg-layer-2 p-4">
                    <ActionForm action={userAction} hidden={{ id: u.id, op: "reset" }} footer={false} className="flex flex-wrap items-end gap-2">
                      <Input name="password" label="Nouveau mot de passe" type="text" autoComplete="new-password" className="w-60" />
                      <button className="btn btn-secondary">Réinitialiser</button>
                    </ActionForm>
                    <span className="ml-auto flex flex-wrap gap-2">
                      {locked && <RowAction action={userAction} hidden={{ id: u.id, op: "unlock" }} label="Débloquer" />}
                      {u.id !== s.uid && (u.active
                        ? <RowAction action={userAction} hidden={{ id: u.id, op: "deactivate" }} label="Désactiver le compte" tone="danger" confirm={`Désactiver le compte de ${u.name} ? Il ne pourra plus se connecter ; son historique est conservé.`} />
                        : <RowAction action={userAction} hidden={{ id: u.id, op: "activate" }} label="Réactiver le compte" />)}
                    </span>
                  </div>
                )}
              </Disclosure>
            );
          })}
        </div>
        {canEdit && (
          <Disclosure className="mt-2 border-t border-line pt-2" summary={<span className="font-medium text-brand">Créer un compte</span>}>
            <ActionForm action={saveUser} submitLabel="Créer le compte"><UserFields /></ActionForm>
          </Disclosure>
        )}
      </Card>

      <Card title="Profils personnalisés" sub="Partez d'un profil existant, puis cochez ou décochez chaque droit. Les écrans visibles restent ceux du profil de base.">
        <div className="divide-y divide-line">
          {roles.map((r) => (
            <Disclosure key={r.id} summary={<span className="flex flex-1 justify-between gap-3"><span className="font-medium">{r.name}</span><span className="text-[0.88rem] text-ink-3">à partir de : {ROLE_LABEL[r.baseRole]}</span></span>}>
              <RoleForm id={r.id} name={r.name} base={r.baseRole} rights={(r.permissions as Right[]) ?? []} readOnly={!canEdit} roleOpts={roleOpts} />
            </Disclosure>
          ))}
          {roles.length === 0 && <p className="py-3 text-ink-3">Aucun profil personnalisé.</p>}
        </div>
        {canEdit && (
          <Disclosure className="mt-2 border-t border-line pt-2" summary={<span className="font-medium text-brand">Créer un profil personnalisé</span>}>
            <RoleForm readOnly={false} roleOpts={roleOpts} base="CASHIER" rights={ROLE_RIGHTS.CASHIER} />
          </Disclosure>
        )}
      </Card>
    </>
  );
}

function RoleForm({ id, name, base, rights, readOnly, roleOpts }: { id?: string; name?: string; base: keyof typeof ROLE_LABEL; rights: Right[]; readOnly: boolean; roleOpts: { value: string; label: string }[] }) {
  return (
    <ActionForm action={saveCustomRole} readOnly={readOnly} hidden={id ? { id } : undefined} submitLabel={id ? "Enregistrer" : "Créer le profil"}>
      <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
        <Input name="name" label="Nom du profil" required defaultValue={name} placeholder="Caissier principal" />
        <Select name="baseRole" label="Profil de base" required defaultValue={base} options={roleOpts} />
      </div>
      <fieldset className="mt-5">
        <legend className="label">Droits</legend>
        <div className="mt-1 grid gap-x-6 sm:grid-cols-2">
          {(Object.entries(RIGHTS) as [Right, string][]).map(([k, l]) => <Check key={k} name={`r_${k}`} label={l} defaultChecked={rights.includes(k)} />)}
        </div>
      </fieldset>
    </ActionForm>
  );
}
