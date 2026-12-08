import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { PageHeader } from "@/components/ui/list";
import { TourForm } from "../Forms";
import { tourOptions } from "../data";

export const metadata: Metadata = { title: "Nouvelle tournée" };

export default async function NewTourPage() {
  const ctx = await pageCtx("deliveries", "deliveries.manage");
  const { today, ...o } = await tourOptions(ctx);
  return (<><PageHeader title="Nouvelle tournée" parent={{ label: "Tournées", href: "/livraisons" }} /><TourForm o={o} today={today} /></>);
}
