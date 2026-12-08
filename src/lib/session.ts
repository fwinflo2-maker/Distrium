import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { can, type Area } from "./permissions";
import { tenantAccess } from "./services/subscription";

export const SESSION_COOKIE = "distrium_session";
const MAX_AGE = 60 * 60 * 12; // 12 h ; l'inactivité (30 min) est gérée côté client (RG-GEN-07)

export interface Session {
  uid: string;
  tid: string;
  tcode: string;
  name: string;
  role: Role;
  depotId: string | null;
  allDepots: boolean;
}

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET manquant ou trop court (32 caractères minimum).");
  return new TextEncoder().encode(s);
}

export async function createSession(s: Session, remember: boolean) {
  const token = await new SignJWT({ ...s }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(key());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/",
    maxAge: remember ? MAX_AGE : undefined,
  });
}

export async function readSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return payload as unknown as Session;
  } catch {
    return null;
  }
}

export async function requireSession(area?: Area): Promise<Session> {
  const s = await readSession();
  if (!s) redirect("/connexion");
  // Abonnement non à jour : plus aucune page de l'application, seulement l'écran de verrouillage.
  if ((await tenantAccess(s.tid)).phase === "locked") redirect("/abonnement");
  if (area && !can(s.role, area)) redirect("/acces-refuse");
  return s;
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}
