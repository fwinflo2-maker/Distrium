import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

// Utilisé par l'application de bureau pour savoir si le serveur répond (RG A21).
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ ok: true, app: "distrium", db: "up", time: new Date().toISOString() });
  } catch {
    return Response.json({ ok: false, app: "distrium", db: "down" }, { status: 503 });
  }
}
