import { logout } from "@/app/connexion/actions";
import { ROLE_LABEL } from "@/lib/permissions";
import type { Role } from "@prisma/client";
import type { Alert } from "@/lib/services/alerts";
import AlertsBell from "./AlertsBell";

export default function Topbar({ name, role, depot, cashOpen, date, alerts }: { name: string; role: Role; depot: string; cashOpen: boolean | null; date: string; alerts: Alert[] }) {
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <header className="flex h-[60px] shrink-0 items-center gap-4 border-b border-line px-5 lg:px-6">
      <div className="flex min-w-0 shrink-0 items-center gap-2.5 whitespace-nowrap text-[0.92rem]">
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-ink-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 10 12 4l9 6v10H3zM9 20v-6h6v6" /></svg>
        <span className="sr-only">Dépôt :</span>
        <span className="font-medium">{depot}</span>
        <span className="hidden text-line-strong xl:inline" aria-hidden>/</span>
        <span className="hidden capitalize text-ink-3 xl:inline">{date}</span>
      </div>

      <form action="/recherche" className="relative mx-auto hidden w-full max-w-[420px] lg:block" role="search">
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></svg>
        <input name="q" aria-label="Recherche globale" placeholder="Client, article ou document"
          className="h-10 w-full rounded-[var(--radius-ui)] border border-transparent bg-layer-2 pl-9 pr-10 text-[0.9rem] outline-none transition-[border-color,box-shadow,background-color] placeholder:text-ink-3 hover:border-line focus:border-brand focus:bg-layer focus:shadow-[0_0_0_3px_rgb(21_82_56/0.12)]" />
        <span className="kbd absolute right-3 top-1/2 -translate-y-1/2 text-ink-3">/</span>
      </form>

      <div className="ml-auto flex items-center gap-1.5">
        {cashOpen !== null && (
          <span className={`pill mr-2 hidden sm:inline-flex ${cashOpen ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
            {cashOpen ? "Caisse ouverte" : "Caisse fermée"}
          </span>
        )}
        <AlertsBell alerts={alerts} />
        <span className="mx-2 h-6 w-px bg-line" aria-hidden />
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-soft text-[0.8rem] font-semibold text-brand ring-1 ring-inset ring-brand/15">{initials}</span>
          <div className="hidden whitespace-nowrap leading-tight sm:block">
            <div className="text-[0.9rem] font-medium">{name}</div>
            <div className="text-[0.78rem] text-ink-3">{ROLE_LABEL[role]}</div>
          </div>
          <form action={logout}>
            <button className="ml-1 grid h-10 w-10 place-items-center rounded-[var(--radius-ui)] text-ink-3 transition-colors hover:bg-layer-2 hover:text-ink" aria-label="Se déconnecter" title="Se déconnecter">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10" /></svg>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
