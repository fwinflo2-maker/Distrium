import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { ActionForm, Check, Input } from "@/components/ui/form";
import { Active, Card, Disclosure, PageHeader, ReadOnlyNote } from "@/components/ui/list";
import { saveDepot } from "../actions";
import { settingsCtx } from "../ctx";

export const metadata: Metadata = { title: "Dépôts" };

export default async function DepotsPage() {
  const { canEdit, db, s } = await settingsCtx();
  const [depots, tenant, users] = await Promise.all([
    db.depot.findMany({ where: { isVehicle: false }, orderBy: { code: "asc" } }),
    prisma.tenant.findUnique({ where: { id: s.tid } }),
    db.user.groupBy({ by: ["depotId"], where: { active: true }, _count: true }),
  ]);
  const active = depots.filter((d) => d.active).length;
  const Fields = ({ d }: { d?: (typeof depots)[number] }) => (
    <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
      <Input name="name" label="Nom" required defaultValue={d?.name} placeholder="Brazzaville Poto-Poto" />
      <Input name="code" label="Code" required defaultValue={d?.code ?? `D${String(depots.length + 1).padStart(2, "0")}`} hint="Utilisé dans les numéros de documents." className="[&_input]:font-mono [&_input]:uppercase" />
      <Input name="address" label="Adresse" defaultValue={d?.address} />
      <Check name="active" label="Actif" defaultChecked={d?.active ?? true} />
    </div>
  );
  return (
    <>
      <PageHeader title="Dépôts" parent={{ label: "Paramètres" }} sub={tenant && `${active} dépôt${active > 1 ? "s" : ""} actif${active > 1 ? "s" : ""} sur ${tenant.maxDepots} permis par votre abonnement.`} />
      {!canEdit && <ReadOnlyNote />}
      <Card title="Vos dépôts">
        <div className="divide-y divide-line">
          {depots.map((d) => (
            <Disclosure key={d.id} summary={
              <span className="flex flex-1 flex-wrap items-center justify-between gap-3">
                <span><span className="font-medium">{d.name}</span> <span className="font-mono text-[0.82rem] text-ink-3">{d.code}</span></span>
                <span className="flex items-center gap-3 text-[0.88rem] text-ink-3">{users.find((u) => u.depotId === d.id)?._count ?? 0} utilisateur(s)<Active on={d.active} /></span>
              </span>}>
              <ActionForm action={saveDepot} readOnly={!canEdit} hidden={{ id: d.id }}><Fields d={d} /></ActionForm>
            </Disclosure>
          ))}
        </div>
        {canEdit && (
          <Disclosure className="mt-2 border-t border-line pt-2" summary={<span className="font-medium text-brand">Créer un dépôt</span>}>
            <ActionForm action={saveDepot} submitLabel="Créer le dépôt"><Fields /></ActionForm>
          </Disclosure>
        )}
      </Card>
    </>
  );
}
