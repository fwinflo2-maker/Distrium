import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { PageHeader } from "@/components/ui/list";
import PackagingForm from "../PackagingForm";

export const metadata: Metadata = { title: "Nouvel emballage" };

export default async function Page() {
  const ctx = await pageCtx("catalog", "catalog.write");
  const c = await ctx.db.company.findFirst({ select: { currency: true } });
  return (<><PageHeader title="Nouvel emballage" parent={{ label: "Emballages", href: "/catalogue/emballages" }} /><PackagingForm p={{}} currency={c?.currency ?? "XAF"} readOnly={false} /></>);
}
