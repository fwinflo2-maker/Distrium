import type { Metadata, Viewport } from "next";
import DriverApp from "./DriverApp";

export const metadata: Metadata = { title: "Ma tournée", manifest: "/livreur.webmanifest", appleWebApp: { capable: true, title: "Livreur" } };
export const viewport: Viewport = { themeColor: "#10291e", width: "device-width", initialScale: 1 };

// Coquille statique, mise en cache sur le téléphone : toutes les données viennent de /api/livreur.
export const dynamic = "force-static";

export default function DriverPage() {
  return <DriverApp />;
}
