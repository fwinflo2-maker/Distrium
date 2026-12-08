import type { Metadata } from "next";
import type { SP } from "@/components/ui/list";
import { PurchasesList } from "../PurchasesList";

export const metadata: Metadata = { title: "Cessions entrantes" };

export default async function InboundTransfersPage({ searchParams }: { searchParams: Promise<SP> }) {
  return <PurchasesList sp={await searchParams} variant="transfers" />;
}
