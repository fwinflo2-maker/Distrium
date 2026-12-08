import type { Metadata } from "next";
import type { SP } from "@/components/ui/list";
import { SalesList } from "../SalesList";

export const metadata: Metadata = { title: "Cessions sortantes" };

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  return <SalesList sp={await searchParams} variant="transfers" />;
}
