import type { Metadata } from "next";
import type { SP } from "@/components/ui/list";
import { SalesList } from "./SalesList";

export const metadata: Metadata = { title: "Ventes" };

export default async function SalesPage({ searchParams }: { searchParams: Promise<SP> }) {
  return <SalesList sp={await searchParams} variant="all" />;
}
