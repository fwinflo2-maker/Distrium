import "server-only";
import { notFound } from "next/navigation";
import { tenantDb } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { readSettings } from "@/lib/settings";

export async function printCtx() {
  const s = await requireSession();
  const db = tenantDb(s.tid);
  const company = await db.company.findFirst();
  if (!company) notFound();
  return { s, db, company, cfg: readSettings(company.settings) };
}
