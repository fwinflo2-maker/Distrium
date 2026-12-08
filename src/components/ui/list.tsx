// Briques des écrans de liste (conventions § 5.3) : en-tête, filtres, tableau triable, pagination de 50.
import Link from "next/link";
import type { ReactNode } from "react";
import AutoSubmit from "./AutoSubmit";
import TableExport from "./TableExport";

export type SP = Record<string, string | string[] | undefined>;
export const PAGE_SIZE = 50;

export function one(sp: SP, k: string): string {
  const v = sp[k];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export function listParams<S extends string>(sp: SP, sorts: readonly S[], def: S, defDir: "asc" | "desc" = "asc") {
  const sort = (sorts as readonly string[]).includes(one(sp, "tri")) ? (one(sp, "tri") as S) : def;
  const dir: "asc" | "desc" = one(sp, "ordre") === "desc" ? "desc" : one(sp, "ordre") === "asc" ? "asc" : defDir;
  const page = Math.max(1, Number(one(sp, "page")) || 1);
  const all = one(sp, "tout") === "1"; // toute la liste, pour l'export
  return { q: one(sp, "q").trim(), sort, dir, page, skip: all ? 0 : (page - 1) * PAGE_SIZE, take: all ? 5000 : PAGE_SIZE };
}

function href(base: string, sp: SP, patch: Record<string, string | null>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) { const x = Array.isArray(v) ? v[0] : v; if (x) u.set(k, x); }
  for (const [k, v] of Object.entries(patch)) { if (v == null || v === "") u.delete(k); else u.set(k, v); }
  const s = u.toString();
  return s ? `${base}?${s}` : base;
}

export function PageHeader({ title, parent, sub, actions }: { title: string; parent?: { label: string; href?: string }; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {parent && (parent.href
          ? <Link href={parent.href} className="inline-flex items-center gap-1 text-ink-3 transition-colors hover:text-ink">
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
              {parent.label}
            </Link>
          : <p className="text-ink-3">{parent.label}</p>)}
        <h1 className="mt-1 text-[1.85rem] font-semibold leading-tight tracking-[-0.03em]">{title}</h1>
        {sub && <div className="mt-1.5 text-ink-3">{sub}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function NewButton({ href: h, label }: { href: string; label: string }) {
  return (
    <Link href={h} className="btn btn-primary">
      <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
      {label}
    </Link>
  );
}

/** Barre de filtres en GET : la recherche et les listes déroulantes se combinent. */
export function Filters({ sp, placeholder = "Rechercher", selects = [], period = false }: { sp: SP; placeholder?: string; selects?: { name: string; label: string; options: { value: string; label: string }[] }[]; period?: boolean }) {
  const custom = one(sp, "periode") === "perso";
  return (
    <form method="get" className="mb-4 flex flex-wrap items-center gap-2" role="search">
      {period && <AutoSubmit name="periode" label="Période" value={one(sp, "periode")} options={PERIODS} allLabel="Période : toutes" />}
      {period && custom && <>
        <input type="date" name="du" defaultValue={one(sp, "du")} aria-label="Du" className="input !min-h-10 !w-auto text-[0.92rem]" />
        <input type="date" name="au" defaultValue={one(sp, "au")} aria-label="Au" className="input !min-h-10 !w-auto text-[0.92rem]" />
      </>}
      <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></svg>
        <input name="q" defaultValue={one(sp, "q")} aria-label={placeholder} placeholder={placeholder} className="input !min-h-10 pl-9 text-[0.92rem]" />
      </div>
      {selects.map((s) => (
        <AutoSubmit key={s.name} name={s.name} label={s.label} value={one(sp, s.name)} options={s.options} />
      ))}
      {one(sp, "tri") && <input type="hidden" name="tri" value={one(sp, "tri")} />}
      {one(sp, "ordre") && <input type="hidden" name="ordre" value={one(sp, "ordre")} />}
      <button className="btn btn-secondary !min-h-10">Filtrer</button>
      {(one(sp, "q") || one(sp, "periode") || selects.some((s) => one(sp, s.name))) && <Link href="?" className="btn btn-ghost !min-h-10">Effacer</Link>}
    </form>
  );
}

export interface Column<T> { key: string; label: string; align?: "left" | "right"; sort?: string; className?: string; render: (row: T) => ReactNode }

export function DataTable<T extends { id: string }>({ rows, columns, sp, base, total, page, rowHref, empty, foot, exportName, rowClass }: {
  rows: T[]; columns: Column<T>[]; sp: SP; base: string; total: number; page: number; rowHref?: (r: T) => string; empty?: ReactNode; foot?: ReactNode; exportName?: string; rowClass?: (r: T) => string;
}) {
  const sort = one(sp, "tri"), dir = one(sp, "ordre");
  const all = one(sp, "tout") === "1";
  const pages = all ? 1 : Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <div className="panel overflow-hidden">
      {rows.length === 0 ? (
        <div className="grid place-items-center px-6 py-16 text-center text-ink-3">{empty ?? "Aucun résultat."}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[0.92rem]">
            <thead>
              <tr className="border-b border-line bg-layer-2/60">
                {columns.map((c) => {
                  const active = c.sort && sort === c.sort;
                  const next = active && dir !== "desc" ? "desc" : "asc";
                  return (
                    <th key={c.key} scope="col" aria-sort={active ? (dir === "desc" ? "descending" : "ascending") : undefined}
                      className={`whitespace-nowrap px-4 py-2.5 text-[0.8rem] font-medium text-ink-3 first:pl-5 last:pr-5 ${c.align === "right" ? "text-right" : "text-left"}`}>
                      {c.sort ? (
                        <Link href={href(base, sp, { tri: c.sort, ordre: next, page: null })} className={`inline-flex items-center gap-1 hover:text-ink ${active ? "text-ink" : ""}`}>
                          {c.label}
                          <span aria-hidden className="text-[0.7rem]">{active ? (dir === "desc" ? "↓" : "↑") : ""}</span>
                        </Link>
                      ) : c.label}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={`relative border-b border-line transition-colors last:border-0 ${rowHref ? "hover:bg-layer-2" : ""} ${rowClass?.(r) ?? ""}`}>
                  {columns.map((c, i) => (
                    <td key={c.key} className={`px-4 py-3 first:pl-5 last:pr-5 ${c.align === "right" ? "num text-right" : ""} ${c.className ?? ""}`}>
                      {i === 0 && rowHref ? <Link href={rowHref(r)} className="font-medium after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">{c.render(r)}</Link> : c.render(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {foot && <tfoot className="border-t border-line-strong bg-layer-2/60 font-medium">{foot}</tfoot>}
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-[0.86rem] text-ink-3">
        <span className="flex items-center gap-3">
          <span className="num">{total.toLocaleString("fr-FR")} élément{total > 1 ? "s" : ""}{pages > 1 && ` · page ${page} sur ${pages}`}</span>
          {exportName && rows.length > 0 && <TableExport name={exportName} />}
          {exportName && (pages > 1 || all) && <Link className="underline underline-offset-2 hover:text-ink" href={href(base, sp, { tout: all ? null : "1", page: null })}>{all ? "Revenir à 50 par page" : "Tout afficher avant d'exporter"}</Link>}
        </span>
        {pages > 1 && (
          <nav className="flex gap-1" aria-label="Pagination">
            {page > 1 ? <Link className="btn btn-secondary !min-h-9 !px-3" href={href(base, sp, { page: String(page - 1) })}>Précédente</Link> : <span className="btn btn-secondary !min-h-9 !px-3 opacity-50">Précédente</span>}
            {page < pages ? <Link className="btn btn-secondary !min-h-9 !px-3" href={href(base, sp, { page: String(page + 1) })}>Suivante</Link> : <span className="btn btn-secondary !min-h-9 !px-3 opacity-50">Suivante</span>}
          </nav>
        )}
      </div>
    </div>
  );
}

export type Tone = "neutral" | "success" | "warning" | "danger" | "info";
const PILL: Record<Tone, string> = { neutral: "bg-layer-2 text-ink-2", success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning", danger: "bg-danger-soft text-danger", info: "bg-info-soft text-info" };
export function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`pill ${PILL[tone]}`}>{children}</span>;
}
export function Active({ on }: { on: boolean }) {
  return on ? <Pill tone="success">Actif</Pill> : <Pill>Inactif</Pill>;
}

/** Message après redirection (?ok=…). */
export function Flash({ sp }: { sp: SP }) {
  const ok = one(sp, "ok");
  return ok ? <div role="status" className="mb-5 rounded-[var(--radius-ui)] border border-success/20 bg-success-soft px-4 py-3 text-[0.94rem] text-success">{ok}</div> : null;
}

/** Onglets de navigation (fiche client, paramètres). */
export function Tabs({ tabs, current }: { tabs: { key: string; label: string; href: string; count?: number }[]; current: string }) {
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line" aria-label="Onglets">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === current ? "page" : undefined}
          className={`-mb-px flex min-h-[44px] items-center gap-2 whitespace-nowrap border-b-2 px-3 text-[0.92rem] transition-colors ${t.key === current ? "border-brand font-medium text-ink" : "border-transparent text-ink-3 hover:text-ink"}`}>
          {t.label}
          {t.count != null && <span className="num rounded-full bg-layer-2 px-1.5 text-[0.78rem] text-ink-3">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function ReadOnlyNote({ children = "Lecture seule : votre profil ne permet pas de modifier ces informations." }: { children?: ReactNode }) {
  return <p className="mb-6 rounded-[var(--radius-ui)] bg-layer-2 px-4 py-3 text-[0.9rem] text-ink-2">{children}</p>;
}

/** Bloc repliable (édition d'une ligne, ajout). */
export function Disclosure({ summary, children, open = false, className = "" }: { summary: ReactNode; children: ReactNode; open?: boolean; className?: string }) {
  return (
    <details open={open} className={`group ${className}`}>
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 3.5 10.5 8 6 12.5" /></svg>
        {summary}
      </summary>
      <div className="pb-2 pt-3">{children}</div>
    </details>
  );
}

export function Card({ title, sub, children, actions }: { title: string; sub?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="panel mb-6 p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[1rem] font-semibold">{title}</h2>
          {sub && <p className="mt-0.5 text-[0.88rem] text-ink-3">{sub}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

// ───────────── Lot 2 : périodes, statuts de documents, dépôts ─────────────

const PERIODS = [
  { value: "aujourdhui", label: "Aujourd'hui" }, { value: "hier", label: "Hier" }, { value: "semaine", label: "Cette semaine" },
  { value: "mois", label: "Ce mois" }, { value: "perso", label: "Personnalisée" },
];

/** Période de filtre (§ 5.3) → bornes [from, to[ en dates UTC à minuit (colonnes DATE). */
export function periodRange(sp: SP, today: Date): { from?: Date; to?: Date } {
  const d = (k: number) => new Date(today.getTime() + k * 86400_000);
  switch (one(sp, "periode")) {
    case "aujourdhui": return { from: today, to: d(1) };
    case "hier": return { from: d(-1), to: today };
    case "semaine": return { from: d(-((today.getUTCDay() + 6) % 7)), to: d(1) };
    case "mois": return { from: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)), to: d(1) };
    case "perso": {
      const du = one(sp, "du"), au = one(sp, "au");
      return { from: du ? new Date(du + "T00:00:00Z") : undefined, to: au ? new Date(new Date(au + "T00:00:00Z").getTime() + 86400_000) : undefined };
    }
    default: return {};
  }
}
export function dateWhere(sp: SP, today: Date) {
  const r = periodRange(sp, today);
  return r.from || r.to ? { date: { ...(r.from && { gte: r.from }), ...(r.to && { lt: r.to }) } } : {};
}

/** Pastilles de statut (§ 5.3) : Brouillon gris, Validé vert, Annulé rouge barré, Partiel orange, Payé vert foncé. */
export function DocStatus({ status, payment }: { status: string; payment?: string | null }) {
  if (status === "DRAFT") return <Pill>Brouillon</Pill>;
  if (status === "CANCELLED") return <span className="pill bg-danger-soft text-danger line-through">Annulé</span>;
  if (payment === "PAID") return <span className="pill bg-brand text-white">Payé</span>;
  if (payment === "PARTIAL") return <Pill tone="warning">Partiel</Pill>;
  if (payment === "UNPAID") return <Pill tone="danger">Impayé</Pill>;
  return <Pill tone="success">Validé</Pill>;
}

export function Totals({ cells, span }: { cells: ReactNode[]; span: number }) {
  return (
    <tr>
      <td colSpan={span} className="px-4 py-3 pl-5 text-[0.86rem] text-ink-3">Total de la sélection</td>
      {cells.map((c, i) => <td key={i} className="num px-4 py-3 text-right last:pr-5">{c}</td>)}
    </tr>
  );
}
