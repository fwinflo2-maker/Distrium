// Animation de démarrage : douze capsules se rangent dans le casier, puis le nom apparaît.
// Tout est en CSS : elle s'affiche dès le premier octet et se retire seule, même si le JavaScript tarde.

/** Exécuté avant l'affichage : une seule fois par session, jamais dans l'application de bureau (qui a la sienne) ni à l'impression. */
export const SPLASH_SCRIPT = `try{if(window.distrium||sessionStorage.getItem("distrium.splash")||location.pathname.indexOf("/impression")===0){document.documentElement.classList.add("no-splash")}else{sessionStorage.setItem("distrium.splash","1")}}catch(e){}`;

export default function Splash() {
  return (
    <div className="splash" aria-hidden>
      <svg viewBox="0 0 220 170" className="splash-crate">
        <rect x="6" y="6" width="208" height="158" rx="18" pathLength={1} className="splash-frame" />
        {Array.from({ length: 12 }, (_, i) => {
          const x = 35 + (i % 4) * 50, y = 35 + Math.floor(i / 4) * 50;
          return (
            <g key={i} className="splash-cap" style={{ animationDelay: `${0.35 + i * 0.07}s` }}>
              <circle cx={x} cy={y} r="19" fill="#1f6b46" />
              <circle cx={x} cy={y} r="11" fill="#d6b77d" />
              <circle cx={x - 3.5} cy={y - 3.5} r="3" fill="#f3e3bd" />
            </g>
          );
        })}
      </svg>
      <p className="splash-name">Distrium</p>
      <span className="splash-bar"><i /></span>
    </div>
  );
}
