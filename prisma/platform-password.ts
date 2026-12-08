/**
 * Définit le mot de passe du compte éditeur « nexus ».
 * Usage (PowerShell) : $env:PLATFORM_PASSWORD = "..." ; npm run platform:password
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const password = process.env.PLATFORM_PASSWORD ?? "";
  if (password.length < 12) throw new Error("PLATFORM_PASSWORD : 12 caractères au minimum.");
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.platformAdmin.upsert({ where: { login: "nexus" }, update: { passwordHash }, create: { login: "nexus", name: "NEXUS TECHNOLOGIES CORP", passwordHash } });
  console.log("Mot de passe du compte « nexus » enregistré.");
}
main().finally(() => prisma.$disconnect());
