import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { scope } from "@/lib/services/scope";
import { PageHeader, one, type SP } from "@/components/ui/list";
import { Statement, statementRange } from "../Statement";

export const metadata: Metadata = { title: "Relevés de compte" };

export default async function StatementsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("customers", "customers.read");
  const sc = await scope(ctx);
  const own = ctx.has("customers.own");
  const customers = await ctx.db.customer.findMany({ where: { isWalkIn: false, ...(own && { salesRepId: ctx.s.uid }) }, orderBy: { name: "asc" }, select: { id: true, name: true, code: true } });
  const cid = customers.some((c) => c.id === one(sp, "client")) ? one(sp, "client") : "";
  const r = statementRange(one(sp, "du"), one(sp, "au"), sc.today);
  const c = customers.find((x) => x.id === cid);
  return (
    <>
      <PageHeader title={c ? `Relevé de compte · ${c.name}` : "Relevés de compte"} parent={{ label: "Clients", href: "/clients" }} sub={c && `${c.code} · du ${r.du.split("-").reverse().join("/")} au ${r.au.split("-").reverse().join("/")}`} />
      <form className="panel mb-6 grid items-end gap-3 p-4 sm:grid-cols-[1fr_10rem_10rem_auto] print:hidden">
        <label className="block"><span className="label">Client</span><select name="client" defaultValue={cid} className="input mt-2"><option value="">Choisir…</option>{customers.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.code}</option>)}</select></label>
        <label className="block"><span className="label">Du</span><input type="date" name="du" defaultValue={r.du} className="input mt-2" /></label>
        <label className="block"><span className="label">Au</span><input type="date" name="au" defaultValue={r.au} className="input mt-2" /></label>
        <button className="btn btn-primary">Afficher le relevé</button>
      </form>
      {c ? <Statement ctx={ctx} customerId={c.id} from={r.from} to={r.to} currency={sc.currency} /> : <p className="panel p-8 text-center text-ink-3">Choisissez un client pour afficher son relevé.</p>}
    </>
  );
}
