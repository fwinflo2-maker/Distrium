import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { PageHeader, ReadOnlyNote } from "@/components/ui/list";
import PackagingForm from "../PackagingForm";

export const metadata: Metadata = { title: "Emballage" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await pageCtx("catalog", "catalog.read");
  const [p, c] = await Promise.all([ctx.db.packaging.findFirst({ where: { id } }), ctx.db.company.findFirst({ select: { currency: true } })]);
  if (!p) notFound();
  const canEdit = ctx.has("catalog.write");
  return (
    <>
      <PageHeader title={p.name} parent={{ label: "Emballages", href: "/catalogue/emballages" }} sub={<span className="font-mono text-[0.86rem]">{p.code}</span>} />
      {!canEdit && <ReadOnlyNote />}
      <PackagingForm p={{ ...p, depositPrice: Number(p.depositPrice) }} currency={c?.currency ?? "XAF"} readOnly={!canEdit} />
    </>
  );
}
