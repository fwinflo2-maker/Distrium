import Link from "next/link";
export default function AccesRefuse() {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-6">
      <div className="max-w-md rounded-[var(--radius-sheet)] bg-layer p-10 text-center shadow-[var(--shadow-sheet)]">
        <p className="pill mx-auto bg-danger-soft text-danger">Accès refusé</p>
        <h1 className="mt-4 text-[1.6rem] font-semibold leading-tight tracking-[-0.03em]">Cet écran n'est pas ouvert à votre profil.</h1>
        <p className="mt-4 text-ink-3">Demandez à l'administrateur de votre entreprise de modifier vos droits si vous en avez besoin.</p>
        <Link href="/tableau-de-bord" className="btn btn-primary mt-6">Retour au tableau de bord</Link>
      </div>
    </main>
  );
}
