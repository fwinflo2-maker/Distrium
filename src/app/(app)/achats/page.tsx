import type { Metadata } from "next";
import type { SP } from "@/components/ui/list";
import { PurchasesList } from "./PurchasesList";

export const metadata: Metadata = { title: "Achats" };

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<SP> }) {
  return <PurchasesList sp={await searchParams} variant="all" />;
}
