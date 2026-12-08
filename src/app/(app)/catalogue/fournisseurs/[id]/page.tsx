import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageCtx } from "@/lib/auth";
import { PageHeader, ReadOnlyNote } from "@/components/ui/list";
import SupplierForm from "../SupplierForm";

export const metadata: Metadata = { title: "Fournisseur" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await pageCtx("catalog", "suppliers.read");
  const [s, c] = await Promise.all([ctx.db.supplier.findFirst({ where: { id } }), ctx.db.company.findFirst()]);
  if (!s) notFound();
  const canEdit = ctx.has("suppliers.write");
  return (
    <>
      <PageHeader title={s.name} parent={{ label: "Fournisseurs", href: "/catalogue/fournisseurs" }} sub={<span className="font-mono text-[0.86rem]">{s.code}</span>} />
      {!canEdit && <ReadOnlyNote />}
      <SupplierForm s={{ ...s, minOrderQty: Number(s.minOrderQty), loadingFee: Number(s.loadingFee) }} currency={c?.currency ?? "XAF"} taxIdLabel={c?.taxIdLabel ?? "NIU"} readOnly={!canEdit} />
    </>
  );
}
