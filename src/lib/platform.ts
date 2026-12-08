// Session de la console éditeur : cookie et clé de signature distincts de ceux des entreprises.
import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const PLATFORM_COOKIE = "distrium_platform";

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET manquant ou trop court (32 caractères minimum).");
  return new TextEncoder().encode(`platform:${s}`);
}

export async function createPlatformSession(id: string) {
  const token = await new SignJWT({ id }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("2h").sign(key());
  (await cookies()).set(PLATFORM_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/plateforme" });
}

export async function requirePlatform(): Promise<string> {
  const token = (await cookies()).get(PLATFORM_COOKIE)?.value;
  if (token) {
    try {
      return (await jwtVerify(token, key())).payload.id as string;
    } catch { /* expiré ou invalide */ }
  }
  redirect("/plateforme/connexion");
}

export async function destroyPlatformSession() {
  (await cookies()).set(PLATFORM_COOKIE, "", { path: "/plateforme", maxAge: 0 });
}
