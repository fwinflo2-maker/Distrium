"use client";

import { useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/** Raccourci discret : trois clics rapprochés sur la bouteille du logo ouvrent la console éditeur. */
export default function AccesEditeur({ children }: { children: ReactNode }) {
  const router = useRouter();
  const clicks = useRef<number[]>([]);
  return (
    <span
      className="inline-flex touch-manipulation select-none"
      onClick={(e) => {
        if (!(e.target as Element).closest("svg")) return; // la bouteille seulement, pas le nom
        clicks.current = [...clicks.current, e.timeStamp].filter((t) => e.timeStamp - t < 1500);
        if (clicks.current.length < 3) return;
        clicks.current = [];
        router.push("/plateforme/connexion");
      }}
    >
      {children}
    </span>
  );
}
