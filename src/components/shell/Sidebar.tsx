"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import type { NavItem } from "./nav";

export default function Sidebar({ items, company }: { items: NavItem[]; company: string }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(localStorage.getItem("distrium.sidebar") === "1"), []);
  const toggle = () => setCollapsed((c) => { localStorage.setItem("distrium.sidebar", c ? "0" : "1"); return !c; });

  return (
    <aside className={`flex h-dvh shrink-0 flex-col text-ink-2 transition-[width] duration-300 ease-[var(--ease-out)] ${collapsed ? "w-[72px]" : "w-[252px]"}`}>
      <div className={`flex h-[68px] items-center ${collapsed ? "justify-center" : "px-5"}`}>
        <Logo compact={collapsed} />
      </div>
      {!collapsed && company && (
        <div className="mx-3 mb-3 flex items-center gap-2.5 rounded-[var(--radius-ui)] px-2 py-1.5" title={company}>
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-ink text-[0.7rem] font-semibold text-white">{company.slice(0, 1).toUpperCase()}</span>
          <span className="truncate text-[0.88rem] font-medium text-ink">{company}</span>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 pb-3" aria-label="Menu principal">
        <ul className="space-y-0.5">
          {items.map((it) => {
            const active = path === it.href || (it.href !== "/tableau-de-bord" && path.startsWith(it.href));
            return (
              <li key={it.href}>
                <Link href={it.href} title={collapsed ? it.label : undefined} aria-current={active ? "page" : undefined}
                  className={`flex min-h-[42px] items-center gap-3 rounded-[var(--radius-ui)] text-[0.92rem] transition-[background-color,color,box-shadow] duration-150 ${collapsed ? "justify-center" : "px-3"} ${active ? "bg-layer font-medium text-ink shadow-[var(--shadow-raised)]" : "hover:bg-black/[0.04] hover:text-ink"}`}>
                  <Icon name={it.icon} className={`h-[18px] w-[18px] shrink-0 ${active ? "text-brand" : ""}`} />
                  {!collapsed && <span className="truncate">{it.label}</span>}
                </Link>
                {active && !collapsed && it.children && (() => {
                  // sous-menu actif : la correspondance la plus précise (ex. /catalogue/articles/… → Articles)
                  const cur = it.children.filter((c) => path === c.href || path.startsWith(c.href + "/")).sort((x, y) => y.href.length - x.href.length)[0]?.href;
                  return (
                  <ul className="mb-2 ml-[21px] mt-1 space-y-0.5 border-l border-line-strong pl-3">
                    {it.children.map((c) => (
                      <li key={c.href}>
                        <Link href={c.href} aria-current={cur === c.href ? "page" : undefined}
                          className={`flex min-h-[36px] items-center rounded-md px-2.5 text-[0.87rem] transition-colors ${cur === c.href ? "font-medium text-ink" : "text-ink-3 hover:text-ink"}`}>{c.label}</Link>
                      </li>
                    ))}
                  </ul>
                  );
                })()}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="px-3 pb-3">
        <button onClick={toggle} className={`flex min-h-[44px] w-full items-center gap-3 rounded-[var(--radius-ui)] text-[0.88rem] text-ink-3 transition-colors hover:bg-black/[0.04] hover:text-ink ${collapsed ? "justify-center" : "px-3"}`} aria-label={collapsed ? "Déplier le menu" : "Replier le menu"}>
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="3.5" y="4.5" width="17" height="15" rx="3" /><path d="M9.5 4.5v15" />
          </svg>
          {!collapsed && "Replier le menu"}
        </button>
      </div>
    </aside>
  );
}
