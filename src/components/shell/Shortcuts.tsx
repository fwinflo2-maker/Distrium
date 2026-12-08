"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Raccourcis F2/F3/F4 (§ 5.1), « / » pour la recherche, déconnexion après inactivité (RG-GEN-07). */
export default function Shortcuts({ idleMinutes = 30 }: { idleMinutes?: number }) {
  const router = useRouter();
  const last = useRef(Date.now());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      last.current = Date.now();
      const map: Record<string, string> = { F2: "/ventes/nouvelle", F3: "/encaissements/nouveau", F4: "/emballages/retour" };
      if (map[e.key]) { e.preventDefault(); router.push(map[e.key]); }
      if (e.key === "/" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('input[name="q"]')?.focus();
      }
    };
    const bump = () => (last.current = Date.now());
    const timer = setInterval(() => {
      if (Date.now() - last.current > idleMinutes * 60000) window.location.href = "/deconnexion";
    }, 30000);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", bump);
    window.addEventListener("pointermove", bump, { passive: true });
    return () => { clearInterval(timer); window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", bump); window.removeEventListener("pointermove", bump); };
  }, [router, idleMinutes]);
  return null;
}
