import Link from "next/link";

/** Livreur (§ 6.5) : sa tournée s'ouvre dans l'application livreur, utilisable sans réseau. */
export default function DriverDashboard() {
  return (
    <>
      <h1 className="mb-6 text-[1.85rem] font-semibold tracking-[-0.03em]">Ma journée</h1>
      <p className="panel mb-4 max-w-2xl p-5 text-ink-2">Sur le téléphone, ouvrez « Ma tournée » au dépôt avant de partir, puis choisissez « Ajouter à l&apos;écran d&apos;accueil » dans le menu du navigateur. La tournée reste disponible sans réseau.</p>
      <div className="flex flex-wrap gap-2">
        <Link href="/livreur" className="btn btn-primary">Ma tournée</Link>
        <Link href="/encaissements/nouveau" className="btn btn-secondary">Encaisser</Link>
        <Link href="/emballages/retour" className="btn btn-secondary">Retour de vides</Link>
      </div>
    </>
  );
}
