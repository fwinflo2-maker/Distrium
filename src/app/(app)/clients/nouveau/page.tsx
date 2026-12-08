import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { PageHeader } from "@/components/ui/list";
import { Notice } from "@/components/ui/form";
import CustomerForm from "../CustomerForm";
import { customerFormContext } from "../data";

export const metadata: Metadata = { title: "Nouveau client" };

export default async function Page() {
  const ctx = await pageCtx("customers", "customers.create");
  const o = await customerFormContext(ctx);
  return (
    <>
      <PageHeader title="Nouveau client" parent={{ label: "Clients", href: "/clients" }} />
      {o.own && <Notice tone="info">Le client sera « en attente de validation » : vous pourrez lui préparer une commande, mais le gérant devra le valider avant toute vente.</Notice>}
      <CustomerForm c={{}} {...o} readOnly={false} />
    </>
  );
}
