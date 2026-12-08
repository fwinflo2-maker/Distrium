import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/db";
import { accessOf, DEFAULT_POLICY, type Access } from "@/lib/subscription";

export const platformSettings = cache(async () =>
  (await prisma.platformSettings.findUnique({ where: { id: "main" } })) ??
  { id: "main", trialDays: 14, ...DEFAULT_POLICY, paymentInstructions: null as string | null, supportPhone: null as string | null,
    contactWhatsapp: null as string | null, contactEmail: null as string | null, legalName: null as string | null, legalAddress: null as string | null, legalRegistration: null as string | null, legalDirector: null as string | null });

/** État d'accès d'une entreprise : lu une fois par requête. */
export const tenantAccess = cache(async (tid: string) => {
  const [tenant, settings] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: tid }, select: { name: true, code: true, status: true, subscriptionEndsAt: true, isTrial: true, lockReason: true } }),
    platformSettings(),
  ]);
  const access: Access = tenant ? accessOf(tenant, settings) : { phase: "locked", daysLeft: null, lockAt: null };
  return { tenant, settings, ...access };
});

export const LOCKED_MESSAGE = "Compte verrouillé : l'abonnement n'est pas à jour. Vos données sont conservées ; contactez Distrium.";
