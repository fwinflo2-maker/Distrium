/**
 * Casier de 12 bouteilles qui tourne en continu.
 *
 * Animation WebP transparente, détourée à l'avance image par image (aucun calcul dans
 * le navigateur). Elle fait un aller-retour : la boucle n'a donc pas de saut.
 */
export default function CasierAnime({ className = "" }: { className?: string }) {
  return (
    <div className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element -- next/image ne conserve pas l'animation */}
      <img
        src="/images/casier-anim.webp"
        alt="Casier de douze bouteilles"
        width={800}
        height={451}
        fetchPriority="high"
        className="absolute inset-0 h-full w-full object-contain"
      />
    </div>
  );
}
