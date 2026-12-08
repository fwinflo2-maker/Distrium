import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { PageHeader } from "@/components/ui/list";
import SupplierForm from "../SupplierForm";

export const metadata: Metadata = { title: "Nouveau fournisseur" };

export default async function Page() {
  const ctx = await pageCtx("catalog", "suppliers.write");
  const c = await ctx.db.company.findFirst();
  return (<><PageHeader title="Nouveau fournisseur" parent={{ label: "Fournisseurs", href: "/catalogue/fournisseurs" }} /><SupplierForm s={{}} currency={c?.currency ?? "XAF"} taxIdLabel={c?.taxIdLabel ?? "NIU"} readOnly={false} /></>);
}
