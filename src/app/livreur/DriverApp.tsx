"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { REASONS, STOP_STATUS, stopStatus } from "@/lib/deliveries";
import type { DriverData, DriverStop, Pending, PendingDelivery, SyncResult } from "@/lib/driver";
import Signature from "./Signature";

const DATA = "distrium.driver.data", QUEUE = "distrium.driver.queue";
const read = <T,>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? "") as T; } catch { return fallback; }
};
const ref = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
type View = { name: "tour" } | { name: "stop"; id: string } | { name: "customer" } | { name: "end" };

export default function DriverApp() {
  const [data, setData] = useState<DriverData | null>(null);
  const [queue, setQueue] = useState<Pending[]>([]);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [view, setView] = useState<View>({ name: "tour" });
  const [online, setOnline] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [notice, setNotice] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const busy = useRef(false);

  const keep = (q: Pending[]) => { localStorage.setItem(QUEUE, JSON.stringify(q)); setQueue(q); };

  /** Envoie la file au dépôt puis recharge la tournée. Sans réseau, rien n'est perdu. */
  const sync = useCallback(async () => {
    if (busy.current || !navigator.onLine) return;
    busy.current = true;
    try {
      const pending = read<Pending[]>(QUEUE, []);
      if (pending.length) {
        const res = await fetch("/api/livreur", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: pending }) });
        if (res.status === 401) return setSignedOut(true);
        if (res.status === 403) return setBlocked(((await res.json()) as { error: string }).error);
        if (!res.ok) return;
        const { results } = (await res.json()) as { results: SyncResult[] };
        // Un élément refusé reste dans la file, avec son message, jusqu'à décision du livreur.
        const done = new Set(results.filter((r) => r.ok).map((r) => r.clientRef));
        keep(read<Pending[]>(QUEUE, []).filter((p) => !done.has(p.clientRef)));
        setNotice(results.filter((r) => r.message).map((r) => r.message!));
      }
      const res = await fetch("/api/livreur", { cache: "no-store" });
      if (res.status === 401) return setSignedOut(true);
      if (res.status === 403) return setBlocked(((await res.json()) as { error: string }).error);
      if (!res.ok) return;
      setBlocked(null);
      const fresh = (await res.json()) as DriverData;
      localStorage.setItem(DATA, JSON.stringify(fresh));
      setData(fresh);
      setSignedOut(false);
    } catch {
      /* réseau coupé pendant l'envoi : on réessaiera */
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    setData(read<DriverData | null>(DATA, null));
    setQueue(read<Pending[]>(QUEUE, []));
    setOnline(navigator.onLine);
    const on = () => { setOnline(true); sync(); };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    const timer = setInterval(sync, 30_000);
    sync().finally(() => setReady(true));
    navigator.serviceWorker?.register("/sw.js", { scope: "/livreur" }).then(async () => {
      const sw = await navigator.serviceWorker.ready;
      // Les fichiers de la page déjà chargés sont copiés pour le prochain démarrage sans réseau.
      const urls = ["/livreur", ...performance.getEntriesByType("resource").map((e) => e.name).filter((u) => u.startsWith(location.origin) && !u.includes("/api/"))];
      sw.active?.postMessage({ type: "precache", urls });
    }).catch(() => {});
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); clearInterval(timer); };
  }, [sync]);

  const add = (p: Pending) => { keep([...read<Pending[]>(QUEUE, []), p]); setView({ name: "tour" }); setTimeout(sync, 0); };

  const money = (v: number) => `${new Intl.NumberFormat("fr-FR").format(v)} ${!data || data.currency === "XAF" ? "F" : data.currency}`;
  const waiting = new Map(queue.filter((p): p is PendingDelivery => p.kind === "delivery").map((p) => [p.stopId, p]));
  const stops = data?.tour?.stops ?? [];
  const stop = view.name === "stop" ? stops.find((s) => s.id === view.id) : null;
  const handled = (s: DriverStop) => s.status !== "pending" || waiting.has(s.id);
  const collected = stops.reduce((a, s) => a + (waiting.get(s.id)?.collected ?? s.collected), 0);

  return (
    <div className="min-h-dvh bg-canvas pb-10">
      <header className="sticky top-0 z-10 bg-side px-4 py-3 text-white">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold">{data?.tour ? data.tour.number : "Ma tournée"}</p>
            <p className="truncate text-[0.8rem] text-side-ink">{data ? `${data.driver}, ${data.company}` : "Distrium Livreur"}</p>
          </div>
          <button onClick={sync} className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-[0.8rem] font-medium">
            {!online ? "Hors ligne" : queue.length ? `Envoyer (${queue.length})` : "À jour"}
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-lg space-y-3 p-4">
        {signedOut && <p role="alert" className="panel p-4">Votre session a expiré. Vos saisies sont gardées sur le téléphone. <Link href="/connexion" className="font-medium text-brand underline">Se reconnecter</Link></p>}
        {notice.map((m, i) => <p key={i} role="alert" className="rounded-[var(--radius-ui)] bg-warning-soft p-3 text-[0.9rem] text-warning">{m}</p>)}

        {view.name === "tour" && (
          <>
            {blocked && <p role="alert" className="rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.9rem] text-danger">{blocked}</p>}
            {!ready && !data?.tour && <p role="status" className="panel p-5 text-ink-2">Chargement de la tournée…</p>}
            {ready && !data?.tour && <p className="panel p-5 text-ink-2">{online ? "Aucune tournée chargée à votre nom pour aujourd'hui." : "Pas de réseau et aucune tournée enregistrée sur ce téléphone. Ouvrez l'application une fois au dépôt avant de partir."}</p>}
            {data?.tour && <p className="text-[0.9rem] text-ink-2">{stops.filter(handled).length} / {stops.length} arrêts traités, {stops.reduce((a, s) => a + s.lines.reduce((t, l) => t + l.quantity, 0), 0)} casiers, {money(stops.reduce((a, s) => a + s.total, 0))} à encaisser</p>}
            <ol className="space-y-2">
              {stops.map((s) => {
                const w = waiting.get(s.id);
                return (
                  <li key={s.id}>
                    <button onClick={() => setView({ name: "stop", id: s.id })} className="panel flex w-full items-center gap-3 p-4 text-left">
                      <span className="num grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand">{s.position}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.customer.name}</span><span className="text-[0.84rem] text-ink-3">{s.customer.district}</span></span>
                      <span className={`pill ${w ? "bg-warning-soft text-warning" : s.status === "pending" ? "bg-layer-2 text-ink-2" : s.status === "delivered" ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>{w ? "À envoyer" : STOP_STATUS[s.status]}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setView({ name: "customer" })} disabled={!data} className="btn btn-secondary">Nouveau client</button>
              <button onClick={() => setView({ name: "end" })} disabled={!data?.tour} className="btn btn-primary">Fin de tournée</button>
            </div>
            {queue.length > 0 && notice.length > 0 && <button onClick={() => { if (window.confirm("Abandonner les saisies refusées par le dépôt ?")) { keep([]); setNotice([]); } }} className="btn btn-ghost w-full">Abandonner les saisies en attente</button>}
          </>
        )}

        {stop && <Stop key={stop.id} s={stop} money={money} done={handled(stop)} onBack={() => setView({ name: "tour" })} onConfirm={add} />}
        {view.name === "customer" && data && <NewCustomer types={data.customerTypes} onBack={() => setView({ name: "tour" })} onConfirm={add} />}

        {view.name === "end" && data?.tour && (
          <section className="panel space-y-3 p-5">
            <h2 className="font-semibold">Fin de tournée</h2>
            <dl className="grid grid-cols-2 gap-y-1.5 text-[0.95rem]">
              <dt>Arrêts traités</dt><dd className="num text-right">{stops.filter(handled).length} / {stops.length}</dd>
              <dt>Encaissé</dt><dd className="num text-right font-semibold">{money(collected)}</dd>
              <dt>Saisies à envoyer</dt><dd className="num text-right">{queue.length}</dd>
            </dl>
            <p className="text-[0.9rem] text-ink-2">{queue.length ? "Envoyez avant de rendre le camion : le dépôt ne peut clôturer qu'avec toutes les livraisons." : "Tout est au dépôt. Remettez l'argent et les vides au caissier."}</p>
            <button onClick={sync} disabled={!online || !queue.length} className="btn btn-primary w-full">Envoyer au dépôt</button>
            <button onClick={() => setView({ name: "tour" })} className="btn btn-ghost w-full">Retour à la tournée</button>
          </section>
        )}
      </main>
    </div>
  );
}

function Stepper({ label, value, max, onChange }: { label: string; value: number; max?: number; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Math.max(0, max == null ? v : Math.min(max, v)));
  return (
    <div className="flex items-center gap-2">
      <span className="min-w-0 flex-1 text-[0.95rem]">{label}</span>
      <button type="button" onClick={() => set(value - 1)} aria-label={`Retirer : ${label}`} className="btn btn-secondary !h-11 !w-11 !px-0">−</button>
      <input inputMode="numeric" aria-label={label} value={value} onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 0)} className="input num !w-16 text-center" />
      <button type="button" onClick={() => set(value + 1)} aria-label={`Ajouter : ${label}`} className="btn btn-secondary !h-11 !w-11 !px-0">+</button>
    </div>
  );
}

function Stop({ s, money, done, onBack, onConfirm }: { s: DriverStop; money: (v: number) => string; done: boolean; onBack: () => void; onConfirm: (p: Pending) => void }) {
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(s.lines.map((l) => [l.articleId, l.quantity])));
  const [empties, setEmpties] = useState<Record<string, number>>({});
  const [absent, setAbsent] = useState(false);
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("cash");
  const [payRef, setPayRef] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [error, setError] = useState("");
  const delivered = s.lines.map((l) => ({ articleId: l.articleId, qty: absent ? 0 : qty[l.articleId] ?? 0 }));
  const status = absent ? "absent" : stopStatus(s.lines.map((l) => ({ articleId: l.articleId, qty: l.quantity })), delivered);
  const c = s.customer;
  const collected = Number(amount.replace(/\s/g, "").replace(",", ".")) || 0;

  const confirm = () => {
    if (status !== "delivered" && !reason) return setError("Choisissez le motif de l'écart.");
    if (collected > 0 && mode === "mobile_money" && !payRef.trim()) return setError("Saisissez la référence Mobile Money.");
    onConfirm({
      kind: "delivery", stopId: s.id, clientRef: ref(), version: s.version, delivered, absent, reason: status === "delivered" ? null : reason,
      empties: Object.entries(empties).filter(([, q]) => q > 0).map(([packagingId, q]) => ({ packagingId, qty: q })),
      collected, payMode: collected > 0 ? mode : null, payRef: payRef.trim() || null, signature, at: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-3">
      <button onClick={onBack} className="btn btn-ghost !px-0">‹ Ma tournée</button>
      <section className="panel p-4">
        <h2 className="text-[1.2rem] font-semibold">{c.name}</h2>
        <p className="text-ink-3">{c.district}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="btn btn-secondary">Appeler</a>
          {c.latitude != null && c.longitude != null && <a href={`https://www.google.com/maps/search/?api=1&query=${c.latitude},${c.longitude}`} target="_blank" rel="noreferrer" className="btn btn-secondary">Voir sur la carte</a>}
        </div>
        <p className="mt-3 text-[0.9rem] text-ink-2">À encaisser : <b className="num">{money(s.total)}</b>. Crédit autorisé : <span className="num">{money(c.creditLimit)}</span></p>
      </section>
      {done ? <p className="panel p-4 text-ink-2">Cet arrêt est déjà enregistré{s.reason ? ` : ${s.reason}` : "."}</p> : (
        <>
          <section className="panel space-y-3 p-4">
            <h3 className="font-semibold">Quantités livrées</h3>
            <label className="flex items-center gap-2"><input type="checkbox" checked={absent} onChange={(e) => setAbsent(e.target.checked)} className="h-5 w-5" />Client absent</label>
            {!absent && s.lines.map((l) => <Stepper key={l.articleId} label={l.name} value={qty[l.articleId] ?? 0} max={l.quantity} onChange={(v) => setQty({ ...qty, [l.articleId]: v })} />)}
            {status !== "delivered" && <label className="block"><span className="label">Motif de l&apos;écart</span><select value={reason} onChange={(e) => setReason(e.target.value)} className="input mt-2"><option value="">Choisir</option>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></label>}
          </section>
          {s.empties.length > 0 && (
            <section className="panel space-y-3 p-4">
              <h3 className="font-semibold">Vides récupérés</h3>
              {s.empties.map((e) => <Stepper key={e.packagingId} label={`${e.name} (doit ${e.expected})`} value={empties[e.packagingId] ?? 0} onChange={(v) => setEmpties({ ...empties, [e.packagingId]: v })} />)}
            </section>
          )}
          <section className="panel space-y-3 p-4">
            <h3 className="font-semibold">Encaissement</h3>
            <label className="block"><span className="label">Montant reçu</span><input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className="input num mt-2" /></label>
            <label className="block"><span className="label">Mode</span><select value={mode} onChange={(e) => setMode(e.target.value)} className="input mt-2"><option value="cash">Espèces</option><option value="mobile_money">Mobile Money</option><option value="cheque">Chèque</option></select></label>
            {mode !== "cash" && <label className="block"><span className="label">Référence</span><input value={payRef} onChange={(e) => setPayRef(e.target.value)} className="input mt-2" /></label>}
          </section>
          <section className="panel p-4"><h3 className="mb-2 font-semibold">Signature du client</h3><Signature onChange={setSignature} /></section>
          {error && <p role="alert" className="rounded-[var(--radius-ui)] bg-danger-soft p-3 text-danger">{error}</p>}
          <button onClick={confirm} className="btn btn-primary w-full !min-h-12 text-base">Confirmer la livraison</button>
        </>
      )}
    </div>
  );
}

function NewCustomer({ types, onBack, onConfirm }: { types: { id: string; name: string }[]; onBack: () => void; onConfirm: (p: Pending) => void }) {
  const [f, setF] = useState({ name: "", phone: "", district: "", customerTypeId: types[0]?.id ?? "" });
  const [pos, setPos] = useState<{ latitude: number; longitude: number } | null>(null);
  const [message, setMessage] = useState("");
  const locate = () => {
    setMessage("Recherche de la position…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({ latitude: p.coords.latitude, longitude: p.coords.longitude }); setMessage("Position enregistrée."); },
      () => setMessage("Position indisponible : autorisez la localisation sur le téléphone."),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (f.name.trim().length < 2 || f.phone.trim().length < 6) return setMessage("Saisissez le nom et le téléphone.");
    onConfirm({ kind: "customer", clientRef: ref(), name: f.name.trim(), phone: f.phone.trim(), district: f.district.trim() || null, customerTypeId: f.customerTypeId, latitude: pos?.latitude ?? null, longitude: pos?.longitude ?? null });
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <button type="button" onClick={onBack} className="btn btn-ghost !px-0">‹ Ma tournée</button>
      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Nouveau client</h2>
        <label className="block"><span className="label">Nom ou enseigne</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="input mt-2" /></label>
        <label className="block"><span className="label">Téléphone</span><input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className="input mt-2" /></label>
        <label className="block"><span className="label">Quartier</span><input value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} className="input mt-2" /></label>
        <label className="block"><span className="label">Type</span><select value={f.customerTypeId} onChange={(e) => setF({ ...f, customerTypeId: e.target.value })} className="input mt-2">{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <button type="button" onClick={locate} className="btn btn-secondary w-full">Prendre la position GPS</button>
        {message && <p role="status" className="text-[0.9rem] text-ink-2">{message}</p>}
        <p className="text-[0.84rem] text-ink-3">Le gérant validera ce client avant sa première vente.</p>
        <button className="btn btn-primary w-full">Enregistrer le client</button>
      </section>
    </form>
  );
}
