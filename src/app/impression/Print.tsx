"use client";
import Link from "next/link";
import { useEffect } from "react";

/** Barre d'impression (masquée sur papier) ; impression automatique après « Valider et imprimer ». */
export default function PrintBar({ auto, back, again }: { auto: boolean; back: string; again?: { href: string; label: string } }) {
  useEffect(() => { if (auto) setTimeout(() => window.print(), 300); }, [auto]);
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2 print:hidden">
      <button onClick={() => window.print()} className="btn btn-primary">Imprimer</button>
      <Link href={back} className="btn btn-secondary">Retour au document</Link>
      {again && <Link href={again.href} className="btn btn-ghost">{again.label}</Link>}
    </div>
  );
}
