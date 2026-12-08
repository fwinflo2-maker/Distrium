/**
 * Entreprise vierge pour essayer l'assistant d'installation (§ 9.1).
 * Usage : npm run db:seed:new  → code NOUVEAU, identifiant admin, mot de passe DEMO_PASSWORD.
 * Recrée l'entreprise à chaque exécution.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const PASSWORD = process.env.DEMO_PASSWORD ?? "Distrium2026!";

async function main() {
  const old = await prisma.tenant.findUnique({ where: { code: "NOUVEAU" } });
  if (old) {
    const t = { tenantId: old.id };
    for (const m of ["auditLog", "rebateRule", "customer", "customerType", "tax", "vatRate", "packaging", "supplier", "category", "user", "depot", "company"] as const) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (prisma as any)[m].deleteMany({ where: t });
    }
    await prisma.tenant.delete({ where: { id: old.id } });
  }
  const tenant = await prisma.tenant.create({ data: { code: "NOUVEAU", name: "Nouvelle entreprise", maxDepots: 2, maxUsers: 5, setupCompleted: false, subscriptionEndsAt: new Date(Date.now() + 30 * 86400_000) } });
  await prisma.user.create({ data: { tenantId: tenant.id, login: "admin", name: "Administrateur", role: "ADMIN", allDepots: true, passwordHash: await bcrypt.hash(PASSWORD, 10) } });
  console.log(`Entreprise vierge prête : code NOUVEAU, identifiant admin, mot de passe ${PASSWORD}`);
}
main().finally(() => prisma.$disconnect());
