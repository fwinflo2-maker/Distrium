"use client";
import Link from "next/link";
import { useActionState, useMemo, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { computePurchase } from "@/lib/flows";
import type { FormState } from "@/lib/forms";
import { savePurchase } from "./actions";

export interface PurchaseForm {
  depotId: string; today: string; currency: string; decimals: number; canValidate: boolean; deposit: boolean;
  suppliers: { id: string; name: string; loadingFee: number; minOrderQty: number; paymentDays: number }[];
  articles: { id: string; name: string; code: string; supplierId: string; price: number; packagingId: string | null }[];
  packagings: { id: string; name: string; depositPrice: number; empties: number; owed: number }[];
}
export interface PurchaseInitial {
  id: string; date: string; supplierId: string; deliveryNoteRef: string | null; invoiceRef: string | null; note: string | null; loadingFees: number | null;
  lines: { articleId: string; qtyOrdered: number; qtyReceived: number; unitPrice: number }[]; packaging: { packagingId: string; returnedEmpty: number; receivedFull: number }[];
}
interface Line { key: number; articleId: string; ordered: string; received: string; price: string }
const parse = (s: string) => { const v = Number(String(s).replace(/[\s  ]/g, "").replace(",", ".")); return Number.isFinite(v) ? v : 0; };
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function PurchaseEditor({ f, initial }: { f: PurchaseForm; initial?: PurchaseInitial }) {
  const money = (v: number) => `${new Intl.NumberFormat("fr-FR", { minimumFractionDigits: f.decimals, maximumFractionDigits: f.decimals }).format(v).replace(/ | /g, " ")} ${f.currency === "XAF" ? "F" : f.currency}`;
  const qty = (v: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(v);
  const [state, action] = useActionState<FormState, FormData>(savePurchase, {});
  const confirmRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef(initial?.lines.length ?? 0);
  const [supplierId, setSupplierId] = useState(initial?.supplierId ?? "");
  const [date, setDate] = useState(initial?.date ?? f.today);
  const [bl, setBl] = useState(initial?.deliveryNoteRef ?? "");
  const [inv, setInv] = useState(initial?.invoiceRef ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [lines, setLines] = useState<Line[]>(() => (initial?.lines ?? []).map((l, i) => ({ key: i, articleId: l.articleId, ordered: l.qtyOrdered ? String(l.qtyOrdered) : "", received: String(l.qtyReceived), price: String(l.unitPrice) })));
  const [ret, setRet] = useState<Record<string, string>>(() => Object.fromEntries((initial?.packaging ?? []).filter((p) => p.returnedEmpty).map((p) => [p.packagingId, String(p.returnedEmpty)])));
  const [full, setFull] = useState<Record<string, string>>(() => Object.fromEntries((initial?.packaging ?? []).map((p) => [p.packagingId, String(p.receivedFull)])));
  const [extraPacks, setExtraPacks] = useState<string[]>(() => (initial?.packaging ?? []).map((p) => p.packagingId));
  const [loading, setLoading] = useState<string | null>(initial?.loadingFees != null ? String(initial.loadingFees) : null);
  const [q, setQ] = useState("");

  const sup = f.suppliers.find((s) => s.id === supplierId);
  const arts = f.articles.filter((a) => a.supplierId === supplierId);
  const found = useMemo(() => { const t = norm(q.trim()); return t ? arts.filter((a) => norm(`${a.name} ${a.code}`).includes(t)).slice(0, 8) : []; }, [q, arts]);
  const art = (id: string) => f.articles.find((a) => a.id === id)!;
  // Pleins reçus préremplis par type d'emballage à partir des quantités reçues (modifiables).
  const autoFull: Record<string, number> = {};
  for (const l of lines) { const p = art(l.articleId).packagingId; if (p) autoFull[p] = (autoFull[p] ?? 0) + parse(l.received); }
  const packIds = [...new Set([...Object.keys(autoFull), ...extraPacks])];
  const packRows = packIds.map((id) => {
    const p = f.packagings.find((x) => x.id === id)!;
    return { id, name: p.name, empties: p.empties, owed: p.owed, receivedFull: full[id] != null && full[id] !== "" ? parse(full[id]) : autoFull[id] ?? 0, returnedEmpty: parse(ret[id] ?? ""), depositUnit: f.deposit ? p.depositPrice : 0 };
  });
  const calc = computePurchase({ lines: lines.map((l) => ({ qtyReceived: parse(l.received), unitPrice: parse(l.price) })), loadingFeePerCase: sup?.loadingFee ?? 0, loadingFees: loading == null || loading === "" ? null : parse(loading), packaging: packRows, decimals: f.decimals });

  function add(a: PurchaseForm["articles"][number]) {
    setLines((ls) => ls.some((l) => l.articleId === a.id) ? ls : [...ls, { key: ++keyRef.current, articleId: a.id, ordered: "", received: "", price: String(a.price) }]);
    setQ("");
    setTimeout(() => document.querySelector<HTMLInputElement>(`[data-rec="${a.id}"]`)?.focus(), 0);
  }
  const upd = (key: number, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const payload = JSON.stringify({
    id: initial?.id ?? null, depotId: f.depotId, date, supplierId, deliveryNoteRef: bl || null, invoiceRef: inv || null, note: note || null, loadingFees: loading == null || loading === "" ? null : parse(loading),
    lines: lines.map((l) => ({ articleId: l.articleId, qtyOrdered: parse(l.ordered), qtyReceived: parse(l.received), unitPrice: parse(l.price) })),
    packaging: packRows.map((p) => ({ packagingId: p.id, returnedEmpty: p.returnedEmpty, receivedFull: p.receivedFull })),
  });

  return (
    <form action={action} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <input type="hidden" name="payload" value={payload} />
      <input type="hidden" name="confirm" ref={confirmRef} defaultValue="" />
      <div className="min-w-0 space-y-6">
        <section className="panel grid gap-4 p-5 md:grid-cols-2">
          <label className="block"><span className="label">Fournisseur *</span>
            <select value={supplierId} onChange={(e) => { if (lines.length && !window.confirm("Changer de fournisseur retire les articles saisis. Continuer ?")) return; setSupplierId(e.target.value); setLines([]); setLoading(null); }} className="input mt-2">
              <option value="">Choisir…</option>{f.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {sup && <span className="mt-1.5 block text-[0.84rem] text-ink-3">Paiement à {sup.paymentDays} j · minimum {qty(sup.minOrderQty)} casiers · chargement {money(sup.loadingFee)} / casier</span>}
          </label>
          <label className="block"><span className="label">Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input num mt-2" /></label>
          <label className="block"><span className="label">N° du bon de livraison</span><input value={bl} onChange={(e) => setBl(e.target.value)} className="input mt-2" /></label>
          <label className="block"><span className="label">N° de facture brasseur</span><input value={inv} onChange={(e) => setInv(e.target.value)} className="input mt-2" /></label>
          <label className="block md:col-span-2"><span className="label">Observation</span><input value={note} onChange={(e) => setNote(e.target.value)} className="input mt-2" /></label>
        </section>

        <section className="panel overflow-hidden">
          <div className="relative border-b border-line p-4">
            <input value={q} onChange={(e) => setQ(e.target.value)} disabled={!sup} aria-label="Ajouter un article" placeholder={sup ? `Ajouter un article ${sup.name}` : "Choisissez d'abord le fournisseur"} className="input !min-h-11"
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (found[0]) add(found[0]); } }} />
            {found.length > 0 && <ul className="absolute inset-x-4 top-full z-20 mt-1 overflow-hidden rounded-[var(--radius-ui)] border border-line bg-layer shadow-[var(--shadow-lift)]">
              {found.map((a) => <li key={a.id}><button type="button" onMouseDown={(e) => { e.preventDefault(); add(a); }} className="flex w-full justify-between px-3.5 py-2.5 text-left text-[0.92rem] hover:bg-brand-soft"><span className="font-medium">{a.name}</span><span className="text-ink-3">{a.code}</span></button></li>)}
            </ul>}
            {sup && !lines.length && <button type="button" onClick={() => arts.forEach(add)} className="mt-2 text-[0.86rem] text-brand hover:underline">Ajouter tous les articles de {sup.name}</button>}
          </div>
          {lines.length > 0 && (
            <table className="w-full text-[0.92rem]">
              <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2.5 font-medium">Article</th><th className="px-3 font-medium">Commandé</th><th className="px-3 font-medium">Reçu *</th><th className="px-3 font-medium">Prix d&apos;achat</th><th className="px-3 text-right font-medium">Montant</th><th className="w-10" /></tr></thead>
              <tbody>{lines.map((l) => { const a = art(l.articleId); const diff = parse(l.ordered) > 0 && parse(l.ordered) !== parse(l.received); return (
                <tr key={l.key} className="border-b border-line last:border-0">
                  <td className="px-5 py-2.5"><div className="font-medium">{a.name}</div><div className="text-[0.8rem] text-ink-3">{a.code}</div></td>
                  <td className="px-3"><input inputMode="decimal" value={l.ordered} onChange={(e) => upd(l.key, { ordered: e.target.value })} placeholder="—" aria-label="Quantité commandée" className="input num !min-h-10 w-20 text-right" /></td>
                  <td className="px-3"><input data-rec={a.id} inputMode="decimal" value={l.received} onChange={(e) => upd(l.key, { received: e.target.value })} aria-label="Quantité reçue" className={`input num !min-h-10 w-20 text-right ${diff ? "!border-warning" : ""}`} /></td>
                  <td className="px-3"><input inputMode="decimal" value={l.price} onChange={(e) => upd(l.key, { price: e.target.value })} aria-label="Prix d'achat" className="input num !min-h-10 w-28 text-right" /></td>
                  <td className="num px-3 text-right">{money(parse(l.received) * parse(l.price))}</td>
                  <td className="pr-4"><button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label={`Retirer ${a.name}`} className="grid h-9 w-9 place-items-center rounded-[var(--radius-ui)] text-ink-3 hover:bg-danger-soft hover:text-danger">×</button></td>
                </tr>); })}</tbody>
            </table>
          )}
        </section>

        <section className="panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
            <h2 className="font-semibold">Emballages avec le brasseur</h2>
            <select value="" onChange={(e) => e.target.value && setExtraPacks((x) => [...new Set([...x, e.target.value])])} aria-label="Ajouter un emballage" className="input !min-h-9 !w-auto text-[0.88rem]">
              <option value="">+ Rendre des vides…</option>{f.packagings.filter((p) => !packIds.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          {packRows.length === 0 ? <p className="px-5 py-6 text-center text-[0.9rem] text-ink-3">Aucun emballage consigné dans cette réception.</p> : (
            <table className="w-full text-[0.92rem]">
              <thead><tr className="border-b border-line text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2 font-medium">Emballage</th><th className="px-3 font-medium">Vides rendus</th><th className="px-3 font-medium">Pleins reçus</th><th className="px-3 text-right font-medium">Vides au dépôt</th><th className="px-5 text-right font-medium">Solde brasseur après</th></tr></thead>
              <tbody>{packRows.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-2.5">{p.name}</td>
                  <td className="px-3"><input inputMode="decimal" value={ret[p.id] ?? ""} placeholder="0" onChange={(e) => setRet({ ...ret, [p.id]: e.target.value })} aria-label={`Vides ${p.name} rendus`} className={`input num !min-h-10 w-20 text-right ${p.returnedEmpty > p.empties ? "!border-danger" : ""}`} /></td>
                  <td className="px-3"><input inputMode="decimal" value={full[p.id] ?? String(p.receivedFull)} onChange={(e) => setFull({ ...full, [p.id]: e.target.value })} aria-label={`Pleins ${p.name} reçus`} className="input num !min-h-10 w-20 text-right" /></td>
                  <td className={`num px-3 text-right ${p.returnedEmpty > p.empties ? "font-semibold text-danger" : "text-ink-3"}`}>{qty(p.empties)}</td>
                  <td className="num px-5 text-right">{qty(p.owed + p.receivedFull - p.returnedEmpty)}</td>
                </tr>))}</tbody>
            </table>
          )}
        </section>
      </div>

      <aside className="xl:sticky xl:top-4 xl:self-start">
        <div className="panel p-5 text-[0.92rem]">
          <dl className="space-y-1.5">
            <div className="flex justify-between"><dt className="text-ink-2">Total marchandise</dt><dd className="num">{money(calc.goods)}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-ink-2">Frais de chargement <span className="text-[0.8rem] text-ink-3">({qty(calc.cases)} cas.)</span></dt>
              <dd><input inputMode="decimal" value={loading ?? String(calc.loading)} onChange={(e) => setLoading(e.target.value)} aria-label="Frais de chargement" className="input num !min-h-9 w-28 text-right" /></dd></div>
            {calc.deposit !== 0 && <div className="flex justify-between"><dt className="text-ink-2">Caution des emballages</dt><dd className="num">{money(calc.deposit)}</dd></div>}
          </dl>
          <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4"><span className="font-semibold">À payer au brasseur</span><span className="figure num text-[1.5rem] font-semibold">{money(calc.total)}</span></div>
          {sup && calc.cases > 0 && calc.cases < sup.minOrderQty && <p className="mt-3 text-[0.86rem] text-warning">Sous le minimum de commande ({qty(sup.minOrderQty)} casiers).</p>}
          {state.error && <p role="alert" className="mt-4 rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.88rem] text-danger">{state.error}</p>}
          {state.warnings && state.warnings.length > 0 && (
            <div role="alert" className="mt-4 rounded-[var(--radius-ui)] border border-warning-line bg-warning-soft p-3 text-[0.88rem] text-warning">
              <ul className="list-disc pl-4">{state.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              <button name="intent" value="validate" onClick={() => { if (confirmRef.current) confirmRef.current.value = "1"; }} className="btn btn-secondary mt-2 !min-h-9 w-full">Valider quand même</button>
            </div>
          )}
          <div className="mt-5 grid gap-2">
            {f.canValidate && <Btn intent="validate" main disabled={!sup}>Valider la réception</Btn>}
            <Btn intent="draft" disabled={!sup}>Enregistrer en brouillon</Btn>
            <Link href="/achats" className="btn btn-ghost">Annuler</Link>
          </div>
        </div>
      </aside>
    </form>
  );
}

function Btn({ intent, main, disabled, children }: { intent: string; main?: boolean; disabled?: boolean; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button name="intent" value={intent} disabled={disabled || pending} className={`btn w-full ${main ? "btn-primary !min-h-12" : "btn-secondary"}`}>{pending && main ? "Enregistrement…" : children}</button>;
}
