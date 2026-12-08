"use client";
import { useActionState, useRef } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/forms";
import { fridgeAction, inventoryAction, lossAction } from "./actions";

type Opt = { id: string; name: string };
function Err({ s }: { s: FormState }) { return s.error ? <p role="alert" className="basis-full rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.88rem] text-danger sm:col-span-full">{s.error}</p> : null; }
function Go({ label, cls = "btn-primary" }: { label: string; cls?: string }) { const { pending } = useFormStatus(); return <button disabled={pending} className={`btn ${cls}`}>{pending ? "Enregistrement…" : label}</button>; }

export function NewInventoryForm({ depotId, categories }: { depotId: string; categories: Opt[] }) {
  const [s, a] = useActionState<FormState, FormData>(inventoryAction, {});
  return (
    <form action={a} className="grid items-end gap-3 sm:grid-cols-[12rem_1fr_1fr_auto]">
      <input type="hidden" name="op" value="create" /><input type="hidden" name="depotId" value={depotId} />
      <label className="block"><span className="label">Objet</span><select name="target" className="input mt-2"><option value="articles">Articles</option><option value="packaging">Emballages vides</option></select></label>
      <label className="block"><span className="label">Catégorie</span><select name="categoryId" className="input mt-2"><option value="">Tout le stock</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className="block"><span className="label">Observation</span><input name="note" className="input mt-2" /></label>
      <Go label="Ouvrir l'inventaire" />
      <Err s={s} />
    </form>
  );
}

/** Saisie du comptage ; en mode aveugle, le théorique n'est pas affiché au compteur. */
export function CountForm({ id, lines, blind, canValidate, editable }: { id: string; blind: boolean; canValidate: boolean; editable: boolean; lines: { id: string; name: string; code: string; theoretical: number; counted: number | null }[] }) {
  const [s, a] = useActionState<FormState, FormData>(inventoryAction, {});
  const op = useRef<HTMLInputElement>(null);
  const q = (v: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(v);
  return (
    <form action={a}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="op" ref={op} defaultValue="count" />
      <div className="panel overflow-hidden">
        <table className="w-full text-[0.92rem]">
          <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">Article</th>{!blind && <th className="px-3 text-right font-medium">Théorique</th>}<th className="px-3 font-medium">Compté</th>{!blind && <th className="px-5 text-right font-medium">Écart</th>}</tr></thead>
          <tbody>{lines.map((l) => { const gap = l.counted == null ? null : l.counted - l.theoretical; return (
            <tr key={l.id} className="border-b border-line last:border-0">
              <td className="px-5 py-2"><span className="font-medium">{l.name}</span> <span className="text-ink-3">{l.code}</span></td>
              {!blind && <td className="num px-3 text-right">{q(l.theoretical)}</td>}
              <td className="px-3 py-1.5">{editable ? <input name={`c_${l.id}`} inputMode="decimal" defaultValue={l.counted ?? ""} aria-label={`Quantité comptée ${l.name}`} className="input num !min-h-10 w-28 text-right" /> : <span className="num">{l.counted == null ? "—" : q(l.counted)}</span>}</td>
              {!blind && <td className={`num px-5 text-right ${gap ? (gap < 0 ? "font-semibold text-danger" : "font-semibold text-success") : "text-ink-3"}`}>{gap == null ? "—" : `${gap > 0 ? "+" : ""}${q(gap)}`}</td>}
            </tr>); })}</tbody>
        </table>
      </div>
      {editable && <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={() => { if (op.current) op.current.value = "count"; }} className="btn btn-secondary">Enregistrer le comptage</button>
        {canValidate && <button onClick={(e) => { if (!window.confirm("Valider l'inventaire ? Chaque écart sera passé en ajustement de stock.")) e.preventDefault(); else if (op.current) op.current.value = "validate"; }} className="btn btn-primary">Valider et ajuster le stock</button>}
      </div>}
      <div className="mt-3"><Err s={s} /></div>
    </form>
  );
}

export function LossForm({ depotId, articles, reasons }: { depotId: string; articles: (Opt & { stock: number })[]; reasons: Record<string, string> }) {
  const [s, a] = useActionState<FormState, FormData>(lossAction, {});
  return (
    <form action={a} className="grid items-end gap-3 sm:grid-cols-[1fr_7rem_10rem_1fr_auto]">
      <input type="hidden" name="op" value="create" /><input type="hidden" name="depotId" value={depotId} />
      <label className="block"><span className="label">Article</span><select name="articleId" className="input mt-2" aria-invalid={!!s.fieldErrors?.articleId}><option value="">Choisir…</option>{articles.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.stock} en stock</option>)}</select></label>
      <label className="block"><span className="label">Quantité</span><input name="quantity" inputMode="decimal" className="input num mt-2" /></label>
      <label className="block"><span className="label">Motif</span><select name="lossReason" className="input mt-2">{Object.entries(reasons).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="block"><span className="label">Observation</span><input name="note" className="input mt-2" /></label>
      <Go label="Enregistrer la perte" />
      <Err s={s} />
    </form>
  );
}

export function FridgeForm({ depotId, articles }: { depotId: string; articles: (Opt & { main: number; fridge: number })[] }) {
  const [s, a] = useActionState<FormState, FormData>(fridgeAction, {});
  const dir = useRef<HTMLInputElement>(null);
  return (
    <form action={a} className="grid items-end gap-3 sm:grid-cols-[1fr_7rem_auto_auto]">
      <input type="hidden" name="depotId" value={depotId} /><input type="hidden" name="dir" ref={dir} defaultValue="in" />
      <label className="block"><span className="label">Article</span><select name="articleId" className="input mt-2">{articles.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.main} principal / {x.fridge} frigo</option>)}</select></label>
      <label className="block"><span className="label">Quantité</span><input name="quantity" inputMode="decimal" className="input num mt-2" /></label>
      <button onClick={() => { if (dir.current) dir.current.value = "in"; }} className="btn btn-primary">Mettre au frigo</button>
      <button onClick={() => { if (dir.current) dir.current.value = "out"; }} className="btn btn-secondary">Sortir du frigo</button>
      <Err s={s} />
    </form>
  );
}
