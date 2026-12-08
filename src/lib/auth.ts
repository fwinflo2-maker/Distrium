// Contrôle des droits fins côté serveur (jamais seulement dans l'interface, § 14).
import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma, tenantDb } from "./db";
import { readSession, requireSession, type Session } from "./session";
import { LOCKED_MESSAGE, tenantAccess } from "./services/subscription";
import { rightsOf, type Area, type Right } from "./permissions";
import { isReadOnly } from "./subscription";

export class Forbidden extends Error {
  constructor() { super("Votre profil ne permet pas cette action. Demandez à l'administrateur de vous donner ce droit."); }
}

const loadRights = cache(async (uid: string, role: Session["role"]) => {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { active: true, customRole: { select: { permissions: true } } } });
  if (!u || !u.active) redirect("/deconnexion");
  return rightsOf(role, u.customRole?.permissions);
});

export interface Ctx { s: Session; rights: Set<Right>; has: (r: Right) => boolean; db: ReturnType<typeof tenantDb> }

/** Pour une page : session + droits ; redirige vers « Accès refusé » si un droit manque. */
export async function pageCtx(area: Area, ...need: Right[]): Promise<Ctx> {
  const s = await requireSession(area);
  const rights = await loadRights(s.uid, s.role);
  if (need.some((r) => !rights.has(r))) redirect("/acces-refuse");
  return { s, rights, has: (r) => rights.has(r), db: tenantDb(s.tid) };
}

/** Pour une action serveur : lève Forbidden si un droit manque. */
export async function actionCtx(...need: Right[]): Promise<Ctx> {
  // Une action répond par un message plutôt que par une redirection.
  const s = await readSession();
  if (!s) redirect("/connexion");
  const { phase, tenant } = await tenantAccess(s.tid);
  if (phase === "locked") throw new Error(LOCKED_MESSAGE);
  const rights = await loadRights(s.uid, s.role);
  if (need.some((r) => !rights.has(r))) throw new Forbidden();
  const db = tenantDb(s.tid);
  if (tenant && isReadOnly(tenant)) throw new Error("Le compte est en lecture seule. Vos données sont conservées ; contactez Distrium.");
  return { s, rights, has: (r) => rights.has(r), db };
}

export async function audit(ctx: Ctx, action: string, entity: string, entityId: string | null, before?: unknown, after?: unknown) {
  await prisma.auditLog.create({
    data: {
      tenantId: ctx.s.tid, userId: ctx.s.uid, action, entity, entityId,
      before: before === undefined ? undefined : JSON.parse(JSON.stringify(before)),
      after: after === undefined ? undefined : JSON.parse(JSON.stringify(after)),
    },
  });
}
