import type { Metadata, Viewport } from "next";
import "./globals.css";
import Splash, { SPLASH_SCRIPT } from "@/components/brand/Splash";

export const metadata: Metadata = {
  title: { default: "Distrium", template: "%s · Distrium" },
  description: "La plateforme de gestion et de pilotage des dépôts de boissons.",
  applicationName: "Distrium",
};

export const viewport: Viewport = { themeColor: "#eceeea" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: SPLASH_SCRIPT }} /></head>
      <body><Splash />{children}</body>
    </html>
  );
}
