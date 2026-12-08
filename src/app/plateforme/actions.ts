"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createPlatformSession, destroyPlatformSession, requirePlatform } from "@/lib/platform";
import { accessOf, endAfterDays, extendEnd } from "@/lib/subscription";
import { platformSettings } from "@/lib/services/subscription";
import { formatDate } from "@/lib/money";
import { companyCodeFromName, freeCompanyCode } from "@/lib/companyCode";
import { whatsappDigits } from "@/lib/contact";

export interface PlatformState { ok?: string; error?: string }

const attempts = new Map<string, { n: number; until: number }>();

export async function platformLogin(_: PlatformState, fd: FormData): Promise<PlatformState> {
  const login = String(fd.get("login") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const a = attempts.get(login);
  if (a && a.n >= 5 && a.until > Date.now()) return { error: "Trop d'essais. Réessayez dans 15 minutes." };
  const admin = await prisma.platformAdmin.findUnique({ where: { login } });
  if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
    attempts.set(login, { n: (a && a.until > Date.now() ? a.n : 0) + 1, until: Date.now() + 15 * 60_000 });
    return { error: "Identifiant ou mot de passe incorrect." };
  }
  // En ligne, le mot de passe de démonstration ne doit jamais ouvrir la console.
  if (process.env.NODE_ENV === "production" && password === (process.env.DEMO_PASSWORD ?? "Distrium2026!"))
    return { error: "Ce compte a encore le mot de passe de démonstration. Définissez-en un nouveau avec « npm run platform:password »." };
  attempts.delete(login);
  await createPlatformSession(admin.id);
  redirect("/plateforme");
}

export async function platformLogout() {
  await destroyPlatformSession();
  redirect("/plateforme/connexion");
}

const subscription = z.object({
  id: z.string().min(1),
  status: z.enum(["ACTIVE", "READ_ONLY", "SUSPENDED"]),
  maxDepots: z.coerce.number().int().min(1).max(100),
  maxUsers: z.coerce.number().int().min(1).max(500),
  endsAt: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  isTrial: z.string().optional(),
  contactPhone: z.string().trim().max(30),
});

export async function saveSubscription(_: PlatformState, fd: FormData): Promise<PlatformState> {
  await requirePlatform();
  const p = subscription.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: "Vérifiez les limites (au moins 1) et la date." };
  const { id, endsAt, isTrial, contactPhone, ...data } = p.data;
  await prisma.tenant.update({ where: { id }, data: { ...data, isTrial: isTrial === "on", contactPhone: contactPhone || null, subscriptionEndsAt: endsAt ? new Date(endsAt + "T00:00:00Z") : null } });
  revalidatePath("/plateforme");
  return { ok: "Réglages enregistrés." };
}

const login = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,32}$/, "Identifiant : 3 à 32 lettres, chiffres, point ou tiret.");
const password = z.string().min(10, "Mot de passe : 10 caractères au minimum.").max(72, "Mot de passe : 72 caractères au maximum.");
const person = z.string().trim().min(2, "Saisissez le nom de la personne.");

const company = z.object({
  // Vide : le code est tiré des initiales du nom.
  code: z.string().trim().toUpperCase().regex(/^([A-Z0-9]{3,12})?$/, "Code : 3 à 12 lettres ou chiffres."),
  name: z.string().trim().min(2, "Saisissez le nom de l'entreprise."),
  adminName: person,
  adminLogin: login,
  password,
  start: z.enum(["trial", "paid"]),
  planId: z.string(),
  months: z.coerce.number().int().min(1).max(36),
  contactPhone: z.string().trim().max(30),
  maxDepots: z.coerce.number().int().min(1).max(100),
  maxUsers: z.coerce.number().int().min(1).max(500),
});

/** L'entreprise et son administrateur naissent ensemble : jamais d'entreprise sans accès. */
export async function createCompany(_: PlatformState, fd: FormData): Promise<PlatformState> {
  await requirePlatform();
  const p = company.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;
  const taken = async (code: string) => !!(await prisma.tenant.findUnique({ where: { code } }));
  if (d.code && (await taken(d.code))) return { error: "Ce code est déjà utilisé." };
  const code = d.code || (await freeCompanyCode(companyCodeFromName(d.name), taken));
  const passwordHash = await bcrypt.hash(d.password, 10);
  const plan = d.planId ? await prisma.plan.findUnique({ where: { id: d.planId } }) : null;
  const trial = d.start === "trial";
  const { trialDays } = await platformSettings();
  const ends = trial ? endAfterDays(trialDays) : extendEnd(null, d.months);
  await prisma.$transaction(async (tx) => {
    const t = await tx.tenant.create({ data: { code, name: d.name, setupCompleted: false, isTrial: trial, subscriptionEndsAt: ends, contactPhone: d.contactPhone || null, plan: plan?.name ?? "standard", maxDepots: plan?.maxDepots ?? d.maxDepots, maxUsers: plan?.maxUsers ?? d.maxUsers } });
    await tx.user.create({ data: { tenantId: t.id, login: d.adminLogin, name: d.adminName, role: "ADMIN", allDepots: true, passwordHash } });
  });
  revalidatePath("/plateforme");
  return { ok: `Entreprise créée. À remettre à ${d.adminName} : code « ${code} », identifiant « ${d.adminLogin} » et le mot de passe saisi. L'assistant d'installation s'ouvrira à la première connexion. ${trial ? "Essai gratuit" : "Abonnement"} jusqu'au ${formatDate(ends)}.${trial ? "" : " Notez la somme reçue dans la fiche de l'entreprise, avec « Mois ajoutés : 0 » (la période est déjà ouverte)."}` };
}

const account = z.object({ tenantId: z.string().min(1), name: person, login, password, role: z.enum(["ADMIN", "MANAGER", "CASHIER", "STOREKEEPER", "SALES", "DRIVER", "ACCOUNTANT"]) });

export async function addAccount(_: PlatformState, fd: FormData): Promise<PlatformState> {
  await requirePlatform();
  const p = account.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const { tenantId, password: pwd, ...d } = p.data;
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) return { error: "Entreprise introuvable." };
  if (await prisma.user.findFirst({ where: { tenantId, login: d.login } })) return { error: "Cet identifiant existe déjà dans l'entreprise." };
  if ((await prisma.user.count({ where: { tenantId, active: true } })) >= tenant.maxUsers) return { error: `La limite de ${tenant.maxUsers} utilisateurs est atteinte : augmentez-la d'abord.` };
  const allDepots = ["ADMIN", "MANAGER", "ACCOUNTANT"].includes(d.role);
  const depot = allDepots ? null : await prisma.depot.findFirst({ where: { tenantId, active: true, isVehicle: false }, orderBy: { code: "asc" } });
  if (!allDepots && !depot) return { error: "Ce profil travaille dans un dépôt : l'administrateur doit d'abord terminer l'installation." };
  await prisma.user.create({ data: { ...d, tenantId, allDepots, depotId: depot?.id ?? null, passwordHash: await bcrypt.hash(pwd, 10) } });
  revalidatePath("/plateforme");
  return { ok: `Compte « ${d.login} » créé.` };
}

export async function resetAccountPassword(_: PlatformState, fd: FormData): Promise<PlatformState> {
  await requirePlatform();
  const p = z.object({ userId: z.string().min(1), password }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const user = await prisma.user.findUnique({ where: { id: p.data.userId } });
  if (!user) return { error: "Compte introuvable." };
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(p.data.password, 10), failedLogins: 0, lockedUntil: null } });
  return { ok: `Nouveau mot de passe enregistré pour « ${user.login} ».` };
}

export async function changeOwnPassword(_: PlatformState, fd: FormData): Promise<PlatformState> {
  const id = await requirePlatform();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  const admin = await prisma.platformAdmin.findUnique({ where: { id } });
  if (!admin || !(await bcrypt.compare(current, admin.passwordHash))) return { error: "Le mot de passe actuel est incorrect." };
  if (next.length < 14 || next.length > 72) return { error: "Nouveau mot de passe : 14 à 72 caractères." };
  await prisma.platformAdmin.update({ where: { id }, data: { passwordHash: await bcrypt.hash(next, 12) } });
  return { ok: "Mot de passe changé." };
}

const refresh = () => revalidatePath("/plateforme", "layout");

const payment = z.object({
  tenantId: z.string().min(1),
  planId: z.string(),
  months: z.coerce.number().int().min(0).max(36),
  amount: z.coerce.number().int().min(0, "Montant : un nombre positif.").max(1_000_000_000),
  method: z.enum(["cash", "mobile_money", "transfer", "cheque"]),
  reference: z.string().trim().max(60),
});

/** Paiement reçu : note la somme, prolonge l'échéance (0 mois : période déjà ouverte) et rouvre le compte. */
export async function recordPayment(_: PlatformState, fd: FormData): Promise<PlatformState> {
  await requirePlatform();
  const p = payment.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;
  const [tenant, plan] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: d.tenantId } }),
    d.planId ? prisma.plan.findUnique({ where: { id: d.planId } }) : null,
  ]);
  if (!tenant) return { error: "Entreprise introuvable." };
  const end = d.months ? extendEnd(tenant.subscriptionEndsAt, d.months) : tenant.subscriptionEndsAt;
  if (!end) return { error: "Indiquez le nombre de mois payés." };
  await prisma.$transaction([
    prisma.tenant.update({ where: { id: tenant.id }, data: { subscriptionEndsAt: end, isTrial: false, status: "ACTIVE", lockReason: null, ...(plan ? { plan: plan.name, maxDepots: plan.maxDepots, maxUsers: plan.maxUsers } : {}) } }),
    prisma.subscriptionPayment.create({ data: { tenantId: tenant.id, plan: plan?.name ?? null, amount: d.amount, months: d.months, method: d.method, reference: d.reference || null, periodEnd: end } }),
  ]);
  refresh();
  return { ok: `Paiement noté. Compte ouvert jusqu'au ${formatDate(end)}.` };
}

/** Essai prolongé ou délai de paiement : des jours de plus, sans paiement. */
export async function grantDays(_: PlatformState, fd: FormData): Promise<PlatformState> {
  await requirePlatform();
  const p = z.object({ tenantId: z.string().min(1), days: z.coerce.number().int().min(1).max(90) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: "Indiquez 1 à 90 jours." };
  const tenant = await prisma.tenant.findUnique({ where: { id: p.data.tenantId } });
  if (!tenant) return { error: "Entreprise introuvable." };
  const from = tenant.subscriptionEndsAt && tenant.subscriptionEndsAt >= endAfterDays(0) ? tenant.subscriptionEndsAt : endAfterDays(0);
  const end = new Date(from.getTime() + p.data.days * 86400_000);
  await prisma.tenant.update({ where: { id: tenant.id }, data: { subscriptionEndsAt: end } });
  refresh();
  return { ok: `Accès prolongé jusqu'au ${formatDate(end)}.` };
}

export async function setLock(_: PlatformState, fd: FormData): Promise<PlatformState> {
  await requirePlatform();
  const p = z.object({ tenantId: z.string().min(1), lock: z.enum(["0", "1"]), reason: z.string().trim().max(190).optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: "Demande incomplète." };
  const lock = p.data.lock === "1";
  const t = await prisma.tenant.update({ where: { id: p.data.tenantId }, data: { status: lock ? "SUSPENDED" : "ACTIVE", lockReason: lock ? p.data.reason || null : null } });
  refresh();
  if (lock) return { ok: "Compte verrouillé. Personne dans l'entreprise ne peut plus l'utiliser." };
  return accessOf(t, await platformSettings()).phase === "locked"
    ? { error: "L'échéance est dépassée : le compte reste verrouillé. Enregistrez un paiement ou accordez un délai." }
    : { ok: "Compte déverrouillé." };
}

const settings = z.object({
  trialDays: z.coerce.number().int().min(1).max(90),
  warnDays: z.coerce.number().int().min(1).max(60),
  graceHours: z.coerce.number().int().min(0).max(168),
  paymentInstructions: z.string().trim().max(2000),
  supportPhone: z.string().trim().max(30),
});

export async function saveSettings(_: PlatformState, fd: FormData): Promise<PlatformState> {
  await requirePlatform();
  const p = settings.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: "Vérifiez les durées : essai 1 à 90 jours, messages 1 à 60 jours, délai 0 à 168 heures." };
  const data = { ...p.data, paymentInstructions: p.data.paymentInstructions || null, supportPhone: p.data.supportPhone || null };
  await prisma.platformSettings.upsert({ where: { id: "main" }, update: data, create: { id: "main", ...data } });
  refresh();
  return { ok: "Réglages enregistrés." };
}

const short = z.string().trim().max(190, "190 caractères au maximum par champ.");
const site = z.object({
  contactWhatsapp: short.refine((v) => !v || !!whatsappDigits(v), "Numéro WhatsApp : commencez par l'indicatif du pays, par exemple +242 06 000 00 00."),
  contactEmail: short.refine((v) => !v || z.string().email().safeParse(v).success, "Adresse e-mail non valide."),
  legalName: short,
  legalAddress: short,
  legalRegistration: short,
  legalDirector: short,
});

export async function saveSite(_: PlatformState, fd: FormData): Promise<PlatformState> {
  await requirePlatform();
  const p = site.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const data = Object.fromEntries(Object.entries(p.data).map(([k, v]) => [k, v || null]));
  await prisma.platformSettings.upsert({ where: { id: "main" }, update: data, create: { id: "main", ...data } });
  revalidatePath("/plateforme/site");
  return { ok: "Enregistré. Le site public est à jour." };
}

const planSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(2, "Nom de la formule : 2 caractères au minimum.").max(40),
  monthlyPrice: z.coerce.number().int().min(0).max(100_000_000),
  maxDepots: z.coerce.number().int().min(1).max(100),
  maxUsers: z.coerce.number().int().min(1).max(500),
  active: z.string().optional(),
});

export async function savePlan(_: PlatformState, fd: FormData): Promise<PlatformState> {
  await requirePlatform();
  const p = planSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const { id, active, ...d } = p.data;
  if (await prisma.plan.findFirst({ where: { name: d.name, NOT: { id } } })) return { error: "Une formule porte déjà ce nom." };
  if (id) await prisma.plan.update({ where: { id }, data: { ...d, active: active === "on" } });
  else await prisma.plan.create({ data: d });
  refresh();
  return { ok: "Formule enregistrée." };
}
