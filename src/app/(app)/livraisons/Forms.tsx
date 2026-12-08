"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/forms";
import { capacityWarning, cashReconciliation } from "@/lib/deliveries";
import { saveVehicle, submitTour, tourAction } from "./actions";

function Submit({ children, className = "btn btn-primary" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className={className}>{pending ? "Enregistrement…" : children}</button>;
}
const Err = ({ s }: { s: FormState }) => (s.error ? <p role="alert" className="rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.9rem] text-danger">{s.error}</p> : null);
type Opt = { id: string; name: string };

export function VehicleForm({ v, drivers }: { v?: { id: string; name: string; plate: string; capacity: number; driverId: string | null; active: boolean }; drivers: Opt[] }) {
  const [s, action] = useActionState<FormState, FormData>(saveVehicle, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      {v && <input type="hidden" name="id" value={v.id} />}
      <label className="block"><span className="label block">Nom</span><input name="name" defaultValue={v?.name} required className="input mt-2" /></label>
      <label className="block"><span className="label block">Immatriculation</span><input name="plate" defaultValue={v?.plate} required className="input mt-2 !w-40 uppercase" /></label>
      <label className="block"><span className="label block">Capacité (casiers)</span><input name="capacity" type="number" min={0} defaultValue={v?.capacity ?? 0} className="input num mt-2 !w-32" /></label>
      <label className="block"><span className="label block">Chauffeur habituel</span><select name="driverId" defaultValue={v?.driverId ?? ""} className="input mt-2 !w-auto"><option value="">Aucun</option>{drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="active" defaultChecked={v?.active ?? true} className="h-4 w-4" />Actif</label>
      <Submit className={v ? "btn btn-secondary" : "btn btn-primary"}>{v ? "Enregistrer" : "Ajouter le véhicule"}</Submit>
      <div className="w-full"><Err s={s} /></div>
    </form>
  );
}

export interface OrderOpt { id: string; customer: string; district: string | null; cases: number; total: number; depotId: string }
export interface TourOptions { depots: Opt[]; vehicles: (Opt & { capacity: number; driverId: string | null })[]; drivers: Opt[]; orders: OrderOpt[]; currency: string }
export interface TourInitial { id: string; depotId: string; date: string; vehicleId: string; driverId: string; helper: string; note: string; saleIds: string[] }

export function TourForm({ o, initial, today }: { o: TourOptions; initial?: TourInitial; today: string }) {
  const [s, action] = useActionState<FormState, FormData>(submitTour, {});
  const [f, setF] = useState(() => initial ?? { id: "", depotId: o.depots[0]?.id ?? "", date: today, vehicleId: "", driverId: "", helper: "", note: "", saleIds: [] as string[] });
  const [drag, setDrag] = useState<number | null>(null);
  const set = (patch: Partial<TourInitial>) => setF((x) => ({ ...x, ...patch }));
  const chosen = f.saleIds.map((id) => o.orders.find((x) => x.id === id)).filter((x): x is OrderOpt => !!x);
  const free = o.orders.filter((x) => x.depotId === f.depotId && !f.saleIds.includes(x.id));
  const cases = chosen.reduce((a, x) => a + x.cases, 0);
  const total = chosen.reduce((a, x) => a + x.total, 0);
  const vehicle = o.vehicles.find((v) => v.id === f.vehicleId);
  const warning = capacityWarning(cases, vehicle?.capacity ?? 0);
  const money = (v: number) => `${new Intl.NumberFormat("fr-FR").format(v)} ${o.currency === "XAF" ? "F" : o.currency}`;
  const move = (from: number, to: number) => {
    if (to < 0 || to >= f.saleIds.length) return;
    const ids = [...f.saleIds];
    const [x] = ids.splice(from, 1);
    ids.splice(to, 0, x);
    set({ saleIds: ids });
  };
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="payload" value={JSON.stringify({ ...f, id: f.id || null, saleIds: chosen.map((x) => x.id) })} />
      <section className="panel grid gap-4 p-5 md:grid-cols-3">
        <label className="block"><span className="label">Dépôt</span><select value={f.depotId} onChange={(e) => set({ depotId: e.target.value, saleIds: [] })} className="input mt-2">{o.depots.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="block"><span className="label">Date</span><input type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} className="input mt-2" /></label>
        <label className="block"><span className="label">Véhicule</span><select value={f.vehicleId} onChange={(e) => set({ vehicleId: e.target.value, driverId: f.driverId || o.vehicles.find((v) => v.id === e.target.value)?.driverId || "" })} className="input mt-2"><option value="">Choisir</option>{o.vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}{v.capacity ? ` (${v.capacity} casiers)` : ""}</option>)}</select></label>
        <label className="block"><span className="label">Livreur</span><select value={f.driverId} onChange={(e) => set({ driverId: e.target.value })} className="input mt-2"><option value="">Choisir</option>{o.drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="block"><span className="label">Aide-livreur</span><input value={f.helper} onChange={(e) => set({ helper: e.target.value })} className="input mt-2" /></label>
        <label className="block"><span className="label">Note</span><input value={f.note} onChange={(e) => set({ note: e.target.value })} className="input mt-2" /></label>
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-semibold">Arrêts dans l&apos;ordre</h2>
          <p className="mb-3 text-[0.86rem] text-ink-3">{chosen.length} arrêt(s), {cases} casiers, {money(total)}. Glissez pour changer l&apos;ordre.</p>
          {warning && <p role="alert" className="mb-3 rounded-[var(--radius-ui)] bg-warning-soft p-3 text-[0.9rem] text-warning">{warning}</p>}
          <ol className="space-y-2">{chosen.map((x, i) => (
            <li key={x.id} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag != null) move(drag, i); setDrag(null); }} className="flex cursor-grab items-center gap-3 rounded-[var(--radius-ui)] border border-line px-3 py-2">
              <span className="num w-5 text-ink-3">{i + 1}</span>
              <span className="min-w-0 flex-1"><span className="block font-medium">{x.customer}</span><span className="text-[0.82rem] text-ink-3">{x.district ?? "Quartier non renseigné"}, {x.cases} casiers</span></span>
              <button type="button" onClick={() => move(i, i - 1)} aria-label={`Monter ${x.customer}`} className="btn btn-ghost !min-h-9 !px-2">↑</button>
              <button type="button" onClick={() => move(i, i + 1)} aria-label={`Descendre ${x.customer}`} className="btn btn-ghost !min-h-9 !px-2">↓</button>
              <button type="button" onClick={() => set({ saleIds: f.saleIds.filter((id) => id !== x.id) })} className="btn btn-ghost !min-h-9 !px-2">Retirer</button>
            </li>))}</ol>
          {!chosen.length && <p className="text-ink-3">Ajoutez des commandes depuis la liste.</p>}
        </section>
        <section className="panel p-5">
          <h2 className="mb-3 font-semibold">Commandes en attente</h2>
          <ul className="max-h-[26rem] space-y-2 overflow-y-auto">{free.map((x) => (
            <li key={x.id} className="flex items-center gap-3 rounded-[var(--radius-ui)] border border-line px-3 py-2">
              <span className="min-w-0 flex-1"><span className="block font-medium">{x.customer}</span><span className="text-[0.82rem] text-ink-3">{x.cases} casiers, {money(x.total)}</span></span>
              <button type="button" onClick={() => set({ saleIds: [...f.saleIds, x.id] })} className="btn btn-secondary !min-h-9">Ajouter</button>
            </li>))}</ul>
          {!free.length && <p className="text-ink-3">Aucune commande en attente dans ce dépôt. <Link href="/ventes/nouvelle" className="text-brand underline">Saisir une commande</Link></p>}
        </section>
      </div>
      <Err s={s} />
      <div className="flex gap-2"><Submit>Enregistrer la tournée</Submit><Link href="/livraisons" className="btn btn-ghost">Annuler</Link></div>
    </form>
  );
}

export function CloseTourForm({ id, stops, currency }: { id: string; stops: { collected: number; payMode: string | null }[]; currency: string }) {
  const [s, action] = useActionState<FormState, FormData>(tourAction, {});
  const expected = cashReconciliation(stops, 0).expected;
  const [handed, setHanded] = useState(String(expected));
  const gap = (Number(handed.replace(/\s/g, "").replace(",", ".")) || 0) - expected;
  const money = (v: number) => `${new Intl.NumberFormat("fr-FR").format(v)} ${currency === "XAF" ? "F" : currency}`;
  return (
    <form action={action} className="panel space-y-3 p-5">
      <h2 className="font-semibold">Retour de tournée</h2>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="close" />
      <p className="text-[0.9rem] text-ink-2">Espèces attendues : <b className="num">{money(expected)}</b></p>
      <label className="block"><span className="label">Espèces remises au caissier</span><input name="handed" inputMode="decimal" value={handed} onChange={(e) => setHanded(e.target.value)} className="input num mt-2" /></label>
      <p className={`text-[0.9rem] ${gap ? "text-danger" : "text-success"}`}>Écart : <b className="num">{money(gap)}</b></p>
      {gap !== 0 && <label className="block"><span className="label">Motif de l&apos;écart *</span><input name="gapNote" className="input mt-2" /></label>}
      <p className="text-[0.84rem] text-ink-3">La clôture réintègre les invendus au dépôt et passe les encaissements en caisse.</p>
      <Err s={s} />
      <Submit>Clôturer la tournée</Submit>
    </form>
  );
}
