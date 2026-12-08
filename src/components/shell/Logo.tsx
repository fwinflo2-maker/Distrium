/** Logo Distrium : bouteille épurée à capsule laiton, dans un carré vert bouteille. */
export function Logo({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="9" fill={dark ? "#ffffff" : "#155238"} />
        <path d="M13.75 8.5h4.5v3.2c0 1.2 3.25 2.5 3.25 5.6v7.2a1.5 1.5 0 0 1-1.5 1.5h-8a1.5 1.5 0 0 1-1.5-1.5v-7.2c0-3.1 3.25-4.4 3.25-5.6z" fill={dark ? "#155238" : "#ffffff"} />
        <rect x="13.25" y="5.5" width="5.5" height="2.2" rx="1" fill="#b08a4a" />
      </svg>
      {!compact && <span className={`text-[1.15rem] font-semibold tracking-[-0.03em] ${dark ? "text-white" : "text-ink"}`}>Distrium</span>}
    </span>
  );
}
