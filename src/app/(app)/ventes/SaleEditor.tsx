"use client";
import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { computeSale, salePrice } from "@/lib/flows";
import type { FormState } from "@/lib/forms";
import { saveSale } from "./actions";
import type { SaleForm } from "./data";
import { draftKey, readDraft, writeDraft } from "./saleDraft";

type Article = SaleForm["articles"][number];
type Customer = SaleForm["customers"][number];
interface Line { key: number; articleId: string; qty: string; unit: "case" | "bottle"; price: string; disc: string }
export interface SaleInitial {
  id: string; date: string; customerId: string; kind: "NORMAL" | "FRIDGE" | "TRANSFER_OUT"; delivery: boolean; targetDepotId: string | null; note: string | null;
  lines: { articleId: string; quantity: number; unitPrice: number; discountPct: number }[]; packaging: { packagingId: string; out: number; returned: number }[]; rebate: number;
}

const parse = (s: string) => { const v = Number(String(s).replace(/[\s  ]/g, "").replace(",", ".")); return Number.isFinite(v) ? v : 0; };
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function SaleEditor({ f, initial, mode = "normal" }: { f: SaleForm; initial?: SaleInitial; mode?: "normal" | "counter" | "transfer" }) {
  const money = (v: number) => `${new Intl.NumberFormat("fr-FR", { minimumFractionDigits: f.decimals, maximumFractionDigits: f.decimals }).format(v).replace(/ | /g, " ")} ${f.currency === "XAF" ? "F" : f.currency}`;
  const qty = (v: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(v);
  const walkIn = f.customers.find((c) => c.isWalkIn);
  const [state, action] = useActionState<FormState, FormData>(saveSale, {});
  const keyRef = useRef(initial?.lines.length ?? 0);
  const confirmRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const [date, setDate] = useState(initial?.date ?? f.today);
  const [customerId, setCustomerId] = useState(initial?.customerId ?? walkIn?.id ?? "");
  const [kind, setKind] = useState<SaleInitial["kind"]>(initial?.kind ?? (mode === "transfer" ? "TRANSFER_OUT" : "NORMAL"));
  const [delivery, setDelivery] = useState(initial?.delivery ?? false);
  const [target, setTarget] = useState(initial?.targetDepotId ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [lines, setLines] = useState<Line[]>(() => (initial?.lines ?? []).map((l, i) => ({ key: i, articleId: l.articleId, qty: String(l.quantity), unit: "case", price: String(l.unitPrice), disc: l.discountPct ? String(l.discountPct) : "" })));
  const [returned, setReturned] = useState<Record<string, string>>(() => Object.fromEntries((initial?.packaging ?? []).filter((p) => p.returned).map((p) => [p.packagingId, String(p.returned)])));
  const [outOverride, setOutOverride] = useState<Record<string, string>>({});
  const [rebate, setRebate] = useState(initial?.rebate ? String(initial.rebate) : "");
  const [payMode, setPayMode] = useState(f.paymentModes[0]?.value ?? "cash");
  const [payAmount, setPayAmount] = useState<string | null>(null); // null = suit le net à payer
  const [payRef, setPayRef] = useState("");
  const [force, setForce] = useState(false);

  // Nouvelle saisie seulement : une vente déjà enregistrée est à l'abri au serveur.
  const storeKey = initial ? null : draftKey(mode, f.depotId);
  const [recovered, setRecovered] = useState(false);
  const loaded = useRef(false);
  useEffect(() => {
    if (!storeKey) return;
    const d = readDraft<{ date: string; customerId: string; kind: SaleInitial["kind"]; delivery: boolean; target: string; note: string; lines: Line[]; returned: Record<string, string>; outOverride: Record<string, string>; rebate: string; payMode: string; payAmount: string | null; payRef: string }>(storeKey);
    const kept = d?.lines.filter((l) => f.articles.some((a) => a.id === l.articleId)) ?? [];
    if (d && kept.length) {
      setDate(d.date); setCustomerId(f.customers.some((c) => c.id === d.customerId) ? d.customerId : walkIn?.id ?? ""); setKind(d.kind); setDelivery(d.delivery); setTarget(d.target); setNote(d.note);
      setLines(kept); setReturned(d.returned); setOutOverride(d.outOverride); setRebate(d.rebate); setPayMode(d.payMode); setPayAmount(d.payAmount); setPayRef(d.payRef);
      keyRef.current = Math.max(0, ...kept.map((l) => l.key));
      setRecovered(true);
    }
    loaded.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const snapshot = JSON.stringify({ date, customerId, kind, delivery, target, note, lines, returned, outOverride, rebate, payMode, payAmount, payRef });
  useEffect(() => {
    if (!storeKey || !loaded.current) return;
    writeDraft(storeKey, lines.length ? JSON.parse(snapshot) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot]);

  const customer = f.customers.find((c) => c.id === customerId);
  const type = f.types.find((t) => t.id === customer?.typeId);
  const transfer = kind === "TRANSFER_OUT";
  const fridge = kind === "FRIDGE";
  const art = (id: string) => f.articles.find((a) => a.id === id)!;
  const caseQty = (l: Line) => { const a = art(l.articleId); const q = parse(l.qty); return l.unit === "bottle" ? q / a.unitsPerCase : q; };

  const calc = useMemo(() => computeSale({
    lines: lines.map((l) => { const a = art(l.articleId); return { articleId: a.id, quantity: caseQty(l), unitPrice: parse(l.price), discountPct: parse(l.disc), taxes: a.taxes, packaging: a.packaging }; }),
    packaging: Object.keys({ ...returned, ...outOverride }).map((id) => ({ packagingId: id, returned: parse(returned[id] ?? ""), out: outOverride[id] != null && outOverride[id] !== "" ? parse(outOverride[id]) : undefined, depositPrice: f.articles.find((a) => a.packaging?.id === id)?.packaging?.depositPrice })),
    vatRate: f.vatRate, pricesIncludeVat: f.company.pricesIncludeVat, vatExempt: !!type?.isWholesale && !f.company.vatOnWholesale, decimals: f.decimals,
    depositMode: f.company.depositMode, depositInInvoice: f.company.depositInInvoice, depositExempt: !!customer?.depositExempt, noDeposit: transfer,
    rebateAvailable: customer?.credit ?? 0, rebateRequested: parse(rebate),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [lines, returned, outOverride, customer, type, transfer, rebate]);

  const autoPay = customer?.isWalkIn || mode === "counter";
  const paid = transfer ? 0 : payAmount == null ? (autoPay ? calc.net : 0) : parse(payAmount);
  const change = payMode === "cash" ? Math.max(0, paid - calc.net) : 0;
  const remaining = Math.max(0, calc.net - paid);
  const overCredit = customer && !customer.isWalkIn && remaining > 0 && customer.outstanding + remaining > customer.creditLimit;

  // Quand le client change, les prix se recalculent selon son type (les prix saisis à la main sont remplacés).
  function priceFor(a: Article, t = type, tr = transfer) { return String(salePrice(a, t, tr)); }
  function chooseCustomer(c: Customer) {
    setCustomerId(c.id);
    const t = f.types.find((x) => x.id === c.typeId);
    setLines((ls) => ls.map((l) => ({ ...l, price: priceFor(art(l.articleId), t) })));
    setPayAmount(null);
  }
  function setKindAndPrices(k: SaleInitial["kind"]) {
    setKind(k);
    setLines((ls) => ls.map((l) => ({ ...l, price: priceFor(art(l.articleId), type, k === "TRANSFER_OUT") })));
  }
  function addArticle(a: Article) {
    setLines((ls) => {
      const ex = ls.find((l) => l.articleId === a.id && l.unit === "case");
      if (ex) return ls.map((l) => (l === ex ? { ...l, qty: String(parse(l.qty) + 1) } : l));
      return [...ls, { key: ++keyRef.current, articleId: a.id, qty: "1", unit: "case", price: priceFor(a), disc: "" }];
    });
    setTimeout(() => document.querySelector<HTMLInputElement>(`[data-qty="${a.id}"]`)?.select(), 0);
  }
  const upd = (key: number, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "F9") { e.preventDefault(); formRef.current?.querySelector<HTMLButtonElement>("[data-main]")?.click(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const payload = JSON.stringify({
    id: initial?.id ?? null, depotId: f.depotId, date, customerId: transfer ? walkIn?.id : customerId, kind, delivery, targetDepotId: transfer ? target : null, note,
    lines: lines.map((l) => ({ articleId: l.articleId, quantity: caseQty(l), unitPrice: parse(l.price), discountPct: parse(l.disc) })),
    packaging: calc.packaging.map((p) => ({ packagingId: p.packagingId, out: p.out, returned: p.returned })),
    rebate: calc.rebate, payment: transfer || paid <= 0 ? null : { mode: payMode, amount: Math.min(paid, calc.net), reference: payRef || null }, forceCredit: force,
  });
  const packName = (id: string) => f.articles.find((a) => a.packaging?.id === id)?.packaging?.name ?? "Emballage";
  const priceLocked = f.rights.price === "no" || transfer;
  const canValidate = f.rights.validate;

  return (
    <form ref={formRef} action={action} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]" onSubmit={() => { /* la confirmation est remise à zéro après envoi */ setTimeout(() => { if (confirmRef.current) confirmRef.current.value = ""; }, 0); }}>
      <input type="hidden" name="payload" value={payload} />
      <input type="hidden" name="confirm" ref={confirmRef} defaultValue="" />
      <div className="min-w-0 space-y-6">
        {recovered && (
          <p role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-ui)] bg-warning-soft px-4 py-3 text-warning">
            Saisie interrompue retrouvée. Vérifiez dans la liste des ventes qu&apos;elle n&apos;est pas déjà enregistrée.
            <button type="button" onClick={() => { if (storeKey) writeDraft(storeKey, null); location.reload(); }} className="btn btn-secondary !min-h-9">Repartir de zéro</button>
          </p>
        )}
        {/* En-tête */}
        <section className="panel p-5">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_10rem]">
            {transfer ? (
              <label className="block"><span className="label">Dépôt de destination *</span>
                <select value={target} onChange={(e) => setTarget(e.target.value)} className="input mt-2">
                  <option value="">Choisir…</option>
                  {f.depots.filter((d) => d.id !== f.depotId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
            ) : (
              <CustomerPicker f={f} customer={customer} onPick={chooseCustomer} autoFocus={mode === "normal" && !initial} />
            )}
            <label className="block"><span className="label">Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input num mt-2" />
            </label>
          </div>
          {customer && !transfer && <CustomerBanner c={customer} money={money} qty={qty} packName={packName} />}
          {mode === "normal" && (
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.92rem]">
              <fieldset className="flex items-center gap-1 rounded-[var(--radius-ui)] bg-layer-2 p-1" aria-label="Type de vente">
                {(["NORMAL", ...(f.fridgeEnabled ? ["FRIDGE"] : [])] as const).map((k) => (
                  <button type="button" key={k} onClick={() => setKindAndPrices(k as SaleInitial["kind"])} aria-pressed={kind === k}
                    className={`rounded-[6px] px-3 py-1.5 text-[0.88rem] ${kind === k ? "bg-layer font-medium shadow-[var(--shadow-raised)]" : "text-ink-3 hover:text-ink"}`}>
                    {k === "NORMAL" ? "Normale" : "Frigo"}
                  </button>
                ))}
              </fieldset>
              <label className="flex min-h-[40px] cursor-pointer items-center gap-2"><input type="checkbox" checked={delivery} onChange={(e) => setDelivery(e.target.checked)} className="h-4 w-4 accent-[#155238]" /> À livrer</label>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Observation" aria-label="Observation" className="input !min-h-10 min-w-[200px] flex-1 text-[0.92rem]" />
            </div>
          )}
        </section>

        {/* Lignes articles */}
        <section className="panel overflow-hidden">
          <div className="border-b border-line p-4"><ArticleSearch f={f} onPick={addArticle} fridge={fridge} autoFocus={mode !== "normal" || !!initial} /></div>
          {lines.length === 0 ? (
            <p className="px-5 py-12 text-center text-ink-3">Recherchez un article par nom, code ou code-barres, puis appuyez sur Entrée.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[0.92rem]">
                <thead><tr className="border-b border-line bg-layer-2/60 text-left text-[0.8rem] text-ink-3">
                  <th className="px-4 py-2.5 pl-5 font-medium">Article</th><th className="px-3 py-2.5 text-right font-medium">Stock</th>
                  <th className="px-3 py-2.5 font-medium">Quantité</th><th className="px-3 py-2.5 font-medium">Prix unitaire</th>
                  {f.rights.discount && !transfer && <th className="px-3 py-2.5 font-medium">Remise</th>}
                  <th className="px-3 py-2.5 text-right font-medium">TTC</th><th className="w-10 pr-4" />
                </tr></thead>
                <tbody>
                  {lines.map((l, i) => {
                    const a = art(l.articleId);
                    const avail = fridge ? a.fridgeStock : a.stock;
                    const short = caseQty(l) > avail;
                    const pr = parse(l.price);
                    const bad = (a.minPrice != null && pr < a.minPrice && !transfer) || (f.company.priceMode === "REGULATED" && a.regulated != null && pr > a.regulated && !transfer);
                    return (
                      <tr key={l.key} className="border-b border-line last:border-0">
                        <td className="px-4 py-2.5 pl-5"><div className="font-medium">{a.name}</div><div className="text-[0.8rem] text-ink-3">{a.code}{a.format && ` · ${a.format}`}</div></td>
                        <td className={`num px-3 text-right ${short ? "font-semibold text-danger" : "text-ink-3"}`}>{qty(avail)}</td>
                        <td className="px-3">
                          <div className="flex items-center gap-1">
                            <input data-qty={a.id} inputMode="decimal" value={l.qty} onChange={(e) => upd(l.key, { qty: e.target.value })} aria-label={`Quantité de ${a.name}`} className={`input num !min-h-10 w-20 text-right ${short ? "!border-danger" : ""}`} />
                            {a.unitsPerCase > 1 && (
                              <button type="button" onClick={() => upd(l.key, { unit: l.unit === "case" ? "bottle" : "case", qty: l.unit === "case" ? String(Math.round(parse(l.qty) * a.unitsPerCase)) : String(+(parse(l.qty) / a.unitsPerCase).toFixed(3)) })}
                                className="btn btn-ghost !min-h-10 !px-2 text-[0.8rem]" title="Basculer casiers / bouteilles">{l.unit === "case" ? "cas." : "btl"}</button>
                            )}
                          </div>
                        </td>
                        <td className="px-3"><input inputMode="decimal" value={l.price} readOnly={priceLocked} onChange={(e) => upd(l.key, { price: e.target.value })} aria-label={`Prix de ${a.name}`} className={`input num !min-h-10 w-28 text-right ${bad ? "!border-danger" : ""} ${priceLocked ? "bg-layer-2" : ""}`} /></td>
                        {f.rights.discount && !transfer && <td className="px-3"><input inputMode="decimal" value={l.disc} onChange={(e) => upd(l.key, { disc: e.target.value })} placeholder="0" aria-label={`Remise sur ${a.name} en %`} className="input num !min-h-10 w-16 text-right" /></td>}
                        <td className="num px-3 text-right font-medium">{money(caseQty(l) > 0 ? calc.lines[lines.slice(0, i).filter((x) => caseQty(x) > 0).length]?.ttc ?? 0 : 0)}</td>
                        <td className="pr-4 text-right"><button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="grid h-9 w-9 place-items-center rounded-[var(--radius-ui)] text-ink-3 hover:bg-danger-soft hover:text-danger" aria-label={`Retirer ${a.name}`}>×</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Emballages */}
        {!transfer && calc.packaging.length > 0 && (
          <section className="panel overflow-hidden">
            <div className="flex items-baseline justify-between border-b border-line px-5 py-3">
              <h2 className="font-semibold">Emballages</h2>
              <span className="text-[0.84rem] text-ink-3">{f.company.depositMode === "CASH" ? (customer?.depositExempt ? "Client exonéré de caution" : "Caution payée") : f.company.depositMode === "EXCHANGE" ? "Échange plein / vide : pas de caution" : "Prêt du brasseur"}</span>
            </div>
            <table className="w-full text-[0.92rem]">
              <thead><tr className="border-b border-line text-left text-[0.8rem] text-ink-3"><th className="px-5 py-2 font-medium">Emballage</th><th className="px-3 py-2 font-medium">Sortis</th><th className="px-3 py-2 font-medium">Vides repris</th><th className="px-3 py-2 text-right font-medium">Net</th><th className="px-5 py-2 text-right font-medium">Caution</th></tr></thead>
              <tbody>{calc.packaging.map((p) => (
                <tr key={p.packagingId} className="border-b border-line last:border-0">
                  <td className="px-5 py-2.5">{packName(p.packagingId)}</td>
                  <td className="px-3"><input inputMode="decimal" value={outOverride[p.packagingId] ?? String(p.out)} onChange={(e) => setOutOverride((o) => ({ ...o, [p.packagingId]: e.target.value }))} aria-label="Emballages sortis" className="input num !min-h-10 w-20 text-right" /></td>
                  <td className="px-3"><input inputMode="decimal" value={returned[p.packagingId] ?? ""} placeholder="0" onChange={(e) => setReturned((r) => ({ ...r, [p.packagingId]: e.target.value }))} aria-label="Vides repris" className="input num !min-h-10 w-20 text-right" /></td>
                  <td className="num px-3 text-right">{qty(p.net)}</td>
                  <td className="num px-5 text-right">{money(p.amount)}</td>
                </tr>))}
              </tbody>
            </table>
          </section>
        )}
      </div>

      {/* Pied de vente */}
      <aside className="xl:sticky xl:top-4 xl:self-start">
        <div className="panel p-5">
          <dl className="space-y-1.5 text-[0.92rem]">
            <Row k="Total HT" v={money(calc.ht)} />
            <Row k={`TVA (${qty(type?.isWholesale && !f.company.vatOnWholesale ? 0 : f.vatRate)} %)`} v={money(calc.vat)} />
            {calc.tax > 0 && <Row k="Accises et autres taxes" v={money(calc.tax)} />}
            <Row k="Total TTC marchandise" v={money(calc.ttc)} strong />
            {calc.deposit !== 0 && <Row k="Caution emballages" v={money(calc.deposit)} />}
            {!transfer && (customer?.credit ?? 0) > 0 && (
              <div className="flex items-center justify-between gap-3 py-1">
                <dt className="text-ink-2">Avoir déduit <span className="text-[0.8rem] text-ink-3">(dispo. {money(customer!.credit)})</span></dt>
                <dd><input inputMode="decimal" value={rebate} onChange={(e) => setRebate(e.target.value)} placeholder="0" aria-label="Avoir à déduire" className="input num !min-h-9 w-28 text-right" /></dd>
              </div>
            )}
          </dl>
          <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
            <span className="font-semibold">Net à payer</span>
            <span className="figure num text-[1.6rem] font-semibold tracking-tight">{money(calc.net)}</span>
          </div>
          {!transfer && (
            <div className="mt-4 space-y-2.5 border-t border-line pt-4">
              <div className="label">Payé maintenant</div>
              <div className="flex gap-2">
                <select value={payMode} onChange={(e) => setPayMode(e.target.value)} aria-label="Mode de paiement" className="input !min-h-10 flex-1 text-[0.92rem]">
                  {f.paymentModes.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
                <input inputMode="decimal" value={payAmount ?? String(paid)} onChange={(e) => setPayAmount(e.target.value)} aria-label="Montant payé" className="input num !min-h-10 w-32 text-right" />
              </div>
              {payMode !== "cash" && <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder={payMode === "mobile_money" ? "N° de transaction" : "Référence"} aria-label="Référence du paiement" className="input !min-h-10 text-[0.92rem]" />}
              {payMode === "cash" && !f.cashOpen && paid > 0 && <p className="text-[0.84rem] font-medium text-danger">Caisse fermée : ouvrez-la pour encaisser en espèces.</p>}
              {change > 0 && <Row k="Rendu" v={money(change)} strong />}
              <Row k="Reste dû" v={money(remaining)} strong={remaining > 0} tone={remaining > 0 ? "warning" : undefined} />
              {overCredit && f.rights.manager && (
                <label className="flex cursor-pointer items-start gap-2 rounded-[var(--radius-ui)] bg-warning-soft p-2.5 text-[0.86rem] text-warning">
                  <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#155238]" />
                  Forcer le crédit malgré le plafond (tracé au journal)
                </label>
              )}
            </div>
          )}

          {state.error && <p role="alert" className="mt-4 rounded-[var(--radius-ui)] bg-danger-soft p-3 text-[0.88rem] text-danger">{state.error}</p>}
          {state.warnings && state.warnings.length > 0 && (
            <div role="alert" className="mt-4 rounded-[var(--radius-ui)] border border-warning-line bg-warning-soft p-3 text-[0.88rem] text-warning">
              <p className="font-semibold">À vérifier</p>
              <ul className="mt-1 list-disc pl-4">{state.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              <button name="intent" value="validate" onClick={() => { if (confirmRef.current) confirmRef.current.value = "1"; }} className="btn btn-secondary mt-2 !min-h-9 w-full">Valider quand même</button>
            </div>
          )}

          <div className="mt-5 grid gap-2">
            {mode === "counter" ? (
              <Btn intent="print" main disabled={!lines.length}>Encaisser et imprimer <span className="kbd ml-1 opacity-70">F9</span></Btn>
            ) : canValidate ? (<>
              <Btn intent="validate" main disabled={!lines.length}>{transfer ? "Valider la cession" : "Valider"} <span className="kbd ml-1 opacity-70">F9</span></Btn>
              {!transfer && <Btn intent="print" secondary disabled={!lines.length}>Valider et imprimer</Btn>}
              <div className="grid grid-cols-2 gap-2">
                <Btn intent="draft" ghost disabled={!lines.length}>Brouillon</Btn>
                {!transfer && <Btn intent="order" ghost disabled={!lines.length}>Commande</Btn>}
              </div>
            </>) : (
              <Btn intent="order" main disabled={!lines.length}>Enregistrer la commande</Btn>
            )}
            <Link href="/ventes" onClick={() => { if (storeKey) writeDraft(storeKey, null); }} className="btn btn-ghost">Annuler</Link>
          </div>
        </div>
      </aside>
    </form>
  );
}

function Btn({ intent, children, main, secondary, disabled }: { intent: string; children: React.ReactNode; main?: boolean; secondary?: boolean; ghost?: boolean; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return <button name="intent" value={intent} data-main={main ? "" : undefined} disabled={disabled || pending} className={`btn ${main ? "btn-primary !min-h-12 text-[1rem]" : secondary ? "btn-secondary" : "btn-ghost border border-line"} w-full`}>{pending && main ? "Enregistrement…" : children}</button>;
}

function Row({ k, v, strong, tone }: { k: string; v: string; strong?: boolean; tone?: "warning" }) {
  return <div className={`flex justify-between gap-3 ${tone === "warning" ? "text-warning" : ""}`}><dt className={strong ? "font-medium" : "text-ink-2"}>{k}</dt><dd className={`num ${strong ? "font-semibold" : ""}`}>{v}</dd></div>;
}

function CustomerBanner({ c, money, qty, packName }: { c: Customer; money: (v: number) => string; qty: (v: number) => string; packName: (id: string) => string }) {
  const packs = Object.entries(c.balances).filter(([, v]) => v > 0);
  const over = !c.isWalkIn && c.outstanding > c.creditLimit;
  return (
    <div className={`mt-4 flex flex-wrap gap-x-6 gap-y-1.5 rounded-[var(--radius-ui)] px-4 py-3 text-[0.88rem] ${c.status !== "ACTIVE" || over ? "bg-warning-soft text-warning" : "bg-layer-2 text-ink-2"}`}>
      {c.status === "BLOCKED" && <strong>Client bloqué : vente au comptant uniquement.</strong>}
      {c.status === "PENDING" && <strong>En attente de validation : commande possible, validation impossible.</strong>}
      {!c.isWalkIn && <span>Encours <b className="num">{money(c.outstanding)}</b> / plafond <b className="num">{c.creditLimit ? money(c.creditLimit) : "comptant"}</b></span>}
      {packs.length > 0 && <span>Emballages dus : {packs.map(([id, v]) => `${qty(v)} ${packName(id)}`).join(", ")}</span>}
      {c.credit > 0 && <span>Avoir <b className="num">{money(c.credit)}</b></span>}
      {c.isWalkIn && <span>Client de passage : paiement complet à la vente.</span>}
    </div>
  );
}

function useSearch<T>(items: T[], text: (t: T) => string, limit = 8) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const res = useMemo(() => {
    const t = norm(q.trim());
    if (!t) return [];
    const words = t.split(/\s+/);
    return items.filter((x) => { const s = norm(text(x)); return words.every((w) => s.includes(w)); }).slice(0, limit);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, items]);
  return { q, setQ, i, setI, res };
}

function ArticleSearch({ f, onPick, fridge, autoFocus }: { f: SaleForm; onPick: (a: Article) => void; fridge: boolean; autoFocus?: boolean }) {
  const list = fridge ? f.articles.filter((a) => a.fridge) : f.articles;
  const s = useSearch(list, (a) => `${a.name} ${a.code} ${a.barcode ?? ""} ${a.format ?? ""}`);
  const ref = useRef<HTMLInputElement>(null);
  function pick(a: Article) { onPick(a); s.setQ(""); s.setI(0); }
  return (
    <div className="relative">
      <input ref={ref} autoFocus={autoFocus} value={s.q} onChange={(e) => { s.setQ(e.target.value); s.setI(0); }} role="combobox" aria-expanded={s.res.length > 0} aria-controls="art-list" aria-label="Ajouter un article"
        placeholder="Ajouter un article : nom, code ou code-barres" className="input !min-h-11"
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); s.setI((x) => Math.min(x + 1, s.res.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); s.setI((x) => Math.max(x - 1, 0)); }
          else if (e.key === "Enter") {
            e.preventDefault();
            const exact = list.find((a) => a.barcode === s.q.trim() || a.code.toLowerCase() === s.q.trim().toLowerCase());
            const a = exact ?? s.res[s.i];
            if (a) pick(a);
          } else if (e.key === "Escape") s.setQ("");
        }} />
      {s.res.length > 0 && (
        <ul id="art-list" role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-[var(--radius-ui)] border border-line bg-layer shadow-[var(--shadow-lift)]">
          {s.res.map((a, k) => (
            <li key={a.id} role="option" aria-selected={k === s.i} onMouseDown={(e) => { e.preventDefault(); pick(a); }} onMouseEnter={() => s.setI(k)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-[0.92rem] ${k === s.i ? "bg-brand-soft" : ""}`}>
              <span><span className="font-medium">{a.name}</span> <span className="text-ink-3">{a.code}{a.format && ` · ${a.format}`}</span></span>
              <span className={`num text-[0.84rem] ${(fridge ? a.fridgeStock : a.stock) <= 0 ? "text-danger" : "text-ink-3"}`}>stock {new Intl.NumberFormat("fr-FR").format(fridge ? a.fridgeStock : a.stock)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CustomerPicker({ f, customer, onPick, autoFocus }: { f: SaleForm; customer?: Customer; onPick: (c: Customer) => void; autoFocus?: boolean }) {
  const s = useSearch(f.customers, (c) => `${c.name} ${c.code} ${c.phone}`);
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <span className="label">Client *</span>
      <input autoFocus={autoFocus} value={open ? s.q : customer ? `${customer.name} · ${customer.code}` : ""} onFocus={() => { setOpen(true); s.setQ(""); }} onBlur={() => setTimeout(() => setOpen(false), 120)}
        onChange={(e) => { s.setQ(e.target.value); s.setI(0); }} role="combobox" aria-expanded={open && s.res.length > 0} aria-controls="cust-list" aria-label="Client"
        placeholder="Nom, code ou téléphone" className="input mt-2"
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); s.setI((x) => Math.min(x + 1, s.res.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); s.setI((x) => Math.max(x - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); const c = s.res[s.i]; if (c) { onPick(c); (e.target as HTMLInputElement).blur(); } }
        }} />
      {open && s.res.length > 0 && (
        <ul id="cust-list" role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-[var(--radius-ui)] border border-line bg-layer shadow-[var(--shadow-lift)]">
          {s.res.map((c, k) => (
            <li key={c.id} role="option" aria-selected={k === s.i} onMouseDown={(e) => { e.preventDefault(); onPick(c); setOpen(false); }} onMouseEnter={() => s.setI(k)}
              className={`flex cursor-pointer justify-between gap-3 px-3.5 py-2.5 text-[0.92rem] ${k === s.i ? "bg-brand-soft" : ""}`}>
              <span><span className="font-medium">{c.name}</span> <span className="text-ink-3">{c.code}</span></span>
              <span className="text-[0.84rem] text-ink-3">{c.status === "BLOCKED" ? "bloqué" : c.status === "PENDING" ? "à valider" : c.phone}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
