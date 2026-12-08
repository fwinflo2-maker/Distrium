"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

/** La feuille de travail défile seule : la remonter à chaque changement de page (sinon le message de confirmation reste hors de vue). */
export default function ScrollReset() {
  const path = usePathname();
  const ok = useSearchParams().get("ok");
  useEffect(() => { document.getElementById("work")?.scrollTo({ top: 0 }); }, [path, ok]);
  return null;
}
