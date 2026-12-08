import Link from "next/link";
import { platformLogout } from "./actions";

export default function Header({ title, here }: { title: string; here: "companies" | "settings" | "site" }) {
  const tab = (href: string, label: string, on: boolean) => <Link href={href} aria-current={on ? "page" : undefined} className={`btn ${on ? "btn-secondary" : "btn-ghost"}`}>{label}</Link>;
  return (
    <header className="mb-7">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[1.85rem] font-semibold tracking-[-0.03em]">{title}</h1>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link href="/" className="btn btn-secondary">Voir le site</Link>
          <form action={platformLogout}><button className="btn btn-ghost">Se déconnecter</button></form>
        </div>
      </div>
      <nav className="mt-3 flex flex-wrap gap-2">{tab("/plateforme", "Entreprises", here === "companies")}{tab("/plateforme/abonnements", "Réglages des abonnements", here === "settings")}{tab("/plateforme/site", "Site et contact", here === "site")}</nav>
    </header>
  );
}
