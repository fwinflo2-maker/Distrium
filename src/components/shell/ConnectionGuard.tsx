"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Coupure réseau (A21) : bandeau « Connexion perdue », envois de formulaires retenus
 * (la saisie reste à l'écran) et reconnexion automatique.
 */
export default function ConnectionGuard() {
  const [lost, setLost] = useState(false);
  const lostRef = useRef(false);

  useEffect(() => {
    const set = (v: boolean) => { lostRef.current = v; setLost(v); };
    // « En ligne » pour le navigateur ne suffit pas (Wi-Fi sans Internet) : on interroge le serveur.
    const check = async () => {
      if (!navigator.onLine) return set(true);
      try {
        const r = await fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(8000) });
        set(!r.ok);
      } catch {
        set(true);
      }
    };
    let ticks = 0;
    const timer = setInterval(() => { if (lostRef.current || ++ticks % 6 === 0) check(); }, 5000);
    const off = () => set(true);
    const block = (e: Event) => {
      if (!lostRef.current && navigator.onLine) return;
      e.preventDefault();
      e.stopPropagation();
      set(true);
    };
    window.addEventListener("offline", off);
    window.addEventListener("online", check);
    window.addEventListener("submit", block, true);
    return () => { clearInterval(timer); window.removeEventListener("offline", off); window.removeEventListener("online", check); window.removeEventListener("submit", block, true); };
  }, []);

  if (!lost) return null;
  return (
    <p role="alert" className="fixed inset-x-0 bottom-0 z-50 bg-danger px-5 py-3 text-center text-[0.95rem] font-medium text-white">
      Connexion perdue. Votre saisie reste à l&apos;écran ; enregistrez-la après le retour du réseau. Reconnexion automatique…
    </p>
  );
}
