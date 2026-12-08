"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSession, destroySession, readSession } from "@/lib/session";

const schema = z.object({
  company: z.string().trim().min(2, "Veuillez renseigner le code de votre entreprise.").transform((s) => s.toUpperCase()),
  login: z.string().trim().min(1, "Votre identifiant est requis."),
  password: z.string().min(1, "Veuillez saisir votre mot de passe."),
  remember: z.string().optional(),
});

export interface LoginState { error?: string; field?: string; to?: string }

const LOCK_AFTER = 5;
const LOCK_MINUTES = 15;

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue.message, field: String(issue.path[0]) };
  }
  const { company, login, password, remember } = parsed.data;
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? null;

  const tenant = await prisma.tenant.findUnique({ where: { code: company } });
  if (!tenant) return { error: "Code entreprise inconnu. Vérifiez le code qui vous a été communiqué.", field: "company" };

  const user = await prisma.user.findUnique({ where: { tenantId_login: { tenantId: tenant.id, login } } });
  const generic = "Les informations de connexion sont incorrectes. Vérifiez vos identifiants.";
  if (!user || !user.active) return { error: generic, field: "password" };

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const min = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    return { error: `Compte verrouillé après ${LOCK_AFTER} échecs. Réessayez dans ${min} min ou contactez votre administrateur.` };
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const failed = user.failedLogins + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLogins: failed, lockedUntil: failed >= LOCK_AFTER ? new Date(Date.now() + LOCK_MINUTES * 60000) : null },
    });
    await prisma.auditLog.create({ data: { tenantId: tenant.id, userId: user.id, action: "login_failed", ip } });
    const left = LOCK_AFTER - failed;
    return { error: left > 0 ? `${generic} Il reste ${left} essai${left > 1 ? "s" : ""}.` : `Compte verrouillé pour ${LOCK_MINUTES} minutes.`, field: "password" };
  }

  await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await prisma.auditLog.create({ data: { tenantId: tenant.id, userId: user.id, action: "login", ip } });
  await createSession(
    { uid: user.id, tid: tenant.id, tcode: tenant.code, name: user.name, role: user.role, depotId: user.depotId, allDepots: user.allDepots },
    remember === "on",
  );
  // La page affiche le message de bienvenue, puis ouvre cet écran.
  return { to: tenant.setupCompleted ? "/tableau-de-bord" : "/installation" };
}

export async function logout() {
  const s = await readSession();
  if (s) await prisma.auditLog.create({ data: { tenantId: s.tid, userId: s.uid, action: "logout" } });
  await destroySession();
  redirect("/connexion");
}
