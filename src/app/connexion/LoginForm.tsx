"use client";
import { useActionState, useEffect, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { login, type LoginState } from "./actions";

const NETWORK_ERROR = "Connexion impossible. Vérifiez votre accès Internet et réessayez.";

/** Réseau coupé ou serveur injoignable : message dans le formulaire au lieu d'une page d'erreur. */
async function safeLogin(previous: LoginState, form: FormData): Promise<LoginState> {
  try {
    return await login(previous, form);
  } catch (e) {
    unstable_rethrow(e);
    return { error: NETWORK_ERROR };
  }
}

export default function LoginForm({ signedIn = false }: { signedIn?: boolean }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(safeLogin, {});
  const [company, setCompany] = useState("");
  const [show, setShow] = useState(false);

  // code entreprise mémorisé sur le poste (pratique au dépôt et dans l'application de bureau)
  useEffect(() => setCompany(localStorage.getItem("distrium.company") ?? ""), []);

  const destination = state.to ?? (signedIn ? "/tableau-de-bord" : null);
  useEffect(() => {
    if (!destination) return;
    const timer = setTimeout(() => window.location.replace(destination), 1200);
    return () => clearTimeout(timer);
  }, [destination]);

  return (
    <form action={action} onSubmit={() => localStorage.setItem("distrium.company", company.toUpperCase())} className="space-y-5" noValidate>
      {state.error && (
        <div role="alert" className="flex gap-3 rounded-[var(--radius-ui)] border border-danger/20 bg-danger-soft p-3.5 text-[0.95rem] text-danger">
          <svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0" aria-hidden><circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M10 5.5v5.5M10 13.6v.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          <span>{state.error}</span>
        </div>
      )}

      {destination && (
        <div role="status" className="flex gap-3 rounded-[var(--radius-ui)] border border-brand/20 bg-brand/10 p-3.5 text-[0.95rem] text-brand">
          <svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0" aria-hidden><circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M6.2 10.4l2.6 2.6 5-5.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span>Bienvenue dans votre espace Distrium.</span>
        </div>
      )}

      <div>
        <label htmlFor="company" className="label">Code entreprise</label>
        <input id="company" name="company" className="input mt-2 font-mono uppercase tracking-[0.2em]" autoComplete="organization" placeholder="ABFD"
          value={company} onChange={(e) => setCompany(e.target.value)} autoFocus={!company} aria-invalid={state.field === "company"} />
      </div>
      <div>
        <label htmlFor="login" className="label">Identifiant</label>
        <input id="login" name="login" className="input mt-2" autoComplete="username" placeholder="Votre identifiant professionnel" autoFocus={!!company} aria-invalid={state.field === "login"} />
      </div>
      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="password" className="label">Mot de passe</label>
          <button type="button" onClick={() => setShow((s) => !s)} className="text-[0.84rem] font-medium text-brand underline-offset-4 hover:underline">{show ? "Masquer le mot de passe" : "Afficher le mot de passe"}</button>
        </div>
        <input id="password" name="password" type={show ? "text" : "password"} className="input mt-2" autoComplete="current-password" placeholder="Saisissez votre mot de passe" aria-invalid={state.field === "password"} />
      </div>

      <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-ink-2">
        <input type="checkbox" name="remember" defaultChecked className="h-5 w-5 accent-[#155238]" />
        Rester connecté sur ce poste
      </label>

      <button type="submit" disabled={pending || !!destination} className="btn btn-primary w-full text-base">
        {pending || destination ? "Connexion à votre espace…" : "Accéder à mon espace"}
      </button>
    </form>
  );
}
