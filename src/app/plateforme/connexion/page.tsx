import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/shell/Logo";
import { PlatformLoginForm } from "../Forms";

export const metadata: Metadata = { title: "Console éditeur", robots: { index: false } };

export default function PlatformLoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas p-5">
      <div className="panel w-full max-w-sm p-7">
        <Logo />
        <h1 className="mb-5 mt-5 text-[1.4rem] font-semibold tracking-[-0.03em]">Console éditeur</h1>
        <PlatformLoginForm />
        <Link href="/" className="btn btn-ghost mt-3 w-full">Retour à l&apos;accueil</Link>
      </div>
    </main>
  );
}
