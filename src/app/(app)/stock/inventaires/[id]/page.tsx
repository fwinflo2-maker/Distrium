import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/money";
import { scope } from "@/lib/services/scope";
import { DocStatus, Flash, PageHeader, type SP } from "@/components/ui/list";
import DocAction from "@/components/ui/DocAction";
import { CountForm } from "../../StockForms";
import { inventoryAction } from "../../actions";

export const metadata: Metadata = { title: "Inventaire" };

export default async function InventoryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx("stock");
  const sc = await scope(ctx);
  const inv = await ctx.db.inventory.findFirst({ where: { id }, include: { lines: true } });
  if (!inv) notFound();
  const [articles, packs, users] = await Promise.all([
    ctx.db.article.findMany({ where: { id: { in: inv.lines.map((l) => l.articleId).filter(Boolean) as string[] } }, select: { id: true, name: true, code: true } }),
    ctx.db.packaging.findMany({ select: { id: true, name: true, code: true } }),
    ctx.db.user.findMany({ where: { id: { in: [inv.createdById, inv.validatedById, inv.cancelledById].filter(Boolean) as string[] } }, select: { id: true, name: true } }),
  ]);
  const who = (u: string | null) => users.find((x) => x.id === u)?.name ?? "—";
  const lines = inv.lines.map((l) => { const x = l.articleId ? articles.find((a) => a.id === l.articleId) : packs.find((p) => p.id === l.packagingId); return { id: l.id, name: x?.name ?? "—", code: x?.code ?? "", theoretical: Number(l.theoretical), counted: l.counted == null ? null : Number(l.counted), unitCost: Number(l.unitCost) }; }).sort((a, b) => a.name.localeCompare(b.name));
  const canValidate = ctx.has("stock.validate");
  const draft = inv.status === "DRAFT";
  const blind = draft && sc.cfg.stock.blindInventory && !canValidate;
  const gapValue = lines.reduce((s, l) => s + (l.counted == null ? 0 : (l.counted - l.theoretical) * l.unitCost), 0);
  return (
    <>
      <PageHeader title={inv.number ?? "Inventaire en cours"} parent={{ label: "Inventaires", href: "/stock/inventaires" }}
        sub={<span className="flex flex-wrap items-center gap-2"><DocStatus status={inv.status} /> {formatDate(inv.date)} · {sc.depotName(inv.depotId)} · {inv.target === "packaging" ? "emballages vides" : "articles"} · ouvert par {who(inv.createdById)}{inv.validatedAt && ` · validé par ${who(inv.validatedById)}`}</span>}
        actions={inv.status !== "CANCELLED" && canValidate && <DocAction action={inventoryAction} hidden={{ id, op: "cancel" }} label={draft ? "Abandonner" : "Annuler l'inventaire"} tone="danger" confirm={draft ? "L'inventaire en cours sera abandonné sans ajustement." : "Les ajustements de stock seront retirés."} reason="Motif" />} />
      <Flash sp={sp} />
      {inv.status === "CANCELLED" && <p className="mb-6 rounded-[var(--radius-ui)] bg-danger-soft px-4 py-3 text-danger">Annulé par {who(inv.cancelledById)} : {inv.cancelReason}</p>}
      {blind && <p className="mb-4 max-w-3xl text-[0.92rem] text-ink-2">Comptage à l&apos;aveugle : saisissez ce que vous comptez réellement. Le gérant verra les écarts avant de valider.</p>}
      {!blind && <p className="mb-4 text-[0.92rem] text-ink-2">Valeur des écarts au prix d&apos;achat : <b className={`num ${gapValue < 0 ? "text-danger" : ""}`}>{formatMoney(gapValue, sc.currency)}</b>{draft && " · les lignes laissées vides ne sont pas ajustées."}</p>}
      <CountForm id={id} lines={lines} blind={blind} canValidate={canValidate} editable={draft && ctx.has("stock.adjust")} />
    </>
  );
}
