import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";

// Déconnexion automatique après inactivité (RG-GEN-07).
export function GET(req: Request) {
  const res = NextResponse.redirect(new URL("/connexion", req.url));
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
