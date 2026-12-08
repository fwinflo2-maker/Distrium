import "server-only";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import type { Right } from "@/lib/permissions";

/** Contexte des pages de paramètres : lecture selon le droit, écriture réservée à settings.write. */
export async function settingsCtx(read: Right = "settings.read", write: Right = "settings.write") {
  const ctx = await pageCtx("settings", read);
  const company = await ctx.db.company.findFirst();
  if (!company) notFound();
  return { ...ctx, company, canEdit: ctx.has(write) };
}
