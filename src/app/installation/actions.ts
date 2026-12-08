"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { createSession, requireSession } from "@/lib/session";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { buildSetupPlan, setupSchema } from "@/lib/setup";
import { fieldErrors } from "@/lib/forms";

export interface SetupResult { error?: string; fieldErrors?: Record<string, string> }

const DEFAULT_TYPES = [
  { code: "bar", name: "Bar", isWholesale: false, usesWholesalePrice: true },
  { code: "grossiste", name: "Grossiste", isWholesale: true, usesWholesalePrice: true },
  { code: "restaurant", name: "Restaurant", isWholesale: false, usesWholesalePrice: true },
  { code: "particulier", name: "Particulier", isWholesale: false, usesWholesalePrice: false },
  { code: "revendeur", name: "Revendeur", isWholesale: false, usesWholesalePrice: true },
];

export async function completeSetup(payload: unknown): Promise<SetupResult> {
  const s = await requireSession();
  if (s.role !== "ADMIN") return { error: "Seul l'administrateur de l'entreprise peut terminer l'installation." };
  const tenant = await prisma.tenant.findUnique({ where: { id: s.tid } });
  if (!tenant) return { error: "Entreprise introuvable." };
  if (tenant.setupCompleted) redirect("/tableau-de-bord");

  const parsed = setupSchema.safeParse(payload);
  if (!parsed.success) return { error: "Certaines étapes sont à corriger.", fieldErrors: fieldErrors(parsed.error) };
  const input = parsed.data;
  if (input.depot.newPassword && input.depot.newPassword.length < 8)
    return { error: "Certaines étapes sont à corriger.", fieldErrors: { "depot.newPassword": "Au moins 8 caractères, ou laissez vide pour garder l'actuel." } };

  const plan = buildSetupPlan(input);
  const T = s.tid;
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.company.findUnique({ where: { tenantId: T } });
      const companyData = { ...plan.company, settings: (existing?.settings ?? DEFAULT_SETTINGS) as Prisma.InputJsonValue };
      if (existing) await tx.company.update({ where: { tenantId: T }, data: companyData });
      else await tx.company.create({ data: { ...companyData, tenantId: T } });

      await tx.vatRate.create({ data: { tenantId: T, rate: plan.vatRate, validFrom: today } });
      await tx.category.createMany({ data: plan.categories.map((name) => ({ tenantId: T, name })), skipDuplicates: true });
      const cats = await tx.category.findMany({ where: { tenantId: T } });
      for (const e of plan.excises) {
        const cat = cats.find((c) => c.name === e.category);
        await tx.tax.create({ data: { tenantId: T, name: `Accises ${e.category}`, categoryId: cat?.id, kind: e.kind, value: e.value, validFrom: today } });
      }
      for (const p of plan.packagings)
        await tx.packaging.upsert({ where: { tenantId_code: { tenantId: T, code: p.code } }, create: { tenantId: T, ...p }, update: { depositPrice: p.depositPrice } });
      await tx.supplier.createMany({ data: plan.suppliers.map((x) => ({ tenantId: T, ...x })), skipDuplicates: true });
      for (const r of plan.rebateRules)
        await tx.rebateRule.create({ data: { tenantId: T, name: r.name, direction: r.direction, method: r.method, basis: r.basis, period: r.period, startDate: today, active: false } });
      await tx.customerType.createMany({ data: DEFAULT_TYPES.map((x) => ({ tenantId: T, ...x })), skipDuplicates: true });
      if (!(await tx.customer.findFirst({ where: { tenantId: T, isWalkIn: true } }))) {
        const part = await tx.customerType.findFirst({ where: { tenantId: T, code: "particulier" } });
        await tx.customer.create({ data: { tenantId: T, code: "CLI-00000", name: "CLIENT COMPTANT", customerTypeId: part!.id, phone: "-", isWalkIn: true } });
      }
      const depot = await tx.depot.findFirst({ where: { tenantId: T, isVehicle: false }, orderBy: { createdAt: "asc" } });
      if (depot) await tx.depot.update({ where: { id: depot.id }, data: { name: plan.depot.name, active: true } });
      else await tx.depot.create({ data: { tenantId: T, code: plan.depot.code, name: plan.depot.name } });

      await tx.user.update({
        where: { id: s.uid },
        data: { name: input.depot.adminName, allDepots: true, depotId: null, ...(input.depot.newPassword && { passwordHash: await bcrypt.hash(input.depot.newPassword, 10) }) },
      });
      await tx.tenant.update({ where: { id: T }, data: { setupCompleted: true, name: plan.company.shortName ?? plan.company.legalName } });
      await tx.auditLog.create({ data: { tenantId: T, userId: s.uid, action: "setup", entity: "Tenant", entityId: T, after: JSON.parse(JSON.stringify({ ...plan, categories: plan.categories.length })) } });
    }, { timeout: 20000 });
  } catch (e) {
    console.error(e);
    return { error: "L'installation n'a pas pu être enregistrée. Aucune donnée n'a été modifiée ; réessayez." };
  }
  await createSession({ ...s, name: input.depot.adminName, allDepots: true, depotId: null }, true);
  redirect("/tableau-de-bord");
}
