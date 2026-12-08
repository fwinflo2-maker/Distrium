import type { Metadata } from "next";
import type { SP } from "@/components/ui/list";
import { StatementList } from "./StatementList";

export const metadata: Metadata = { title: "Ristournes à recevoir" };

export default async function ReceivedPage({ searchParams }: { searchParams: Promise<SP> }) {
  return <StatementList sp={await searchParams} direction="received" />;
}
