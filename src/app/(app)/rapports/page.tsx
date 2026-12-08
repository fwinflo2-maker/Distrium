import type { Metadata } from "next";
import Link from "next/link";
import { pageCtx } from "@/lib/auth";
import { reportsFor } from "@/lib/services/reports";
import { PageHeader } from "@/components/ui/list";

export const metadata: Metadata = { title: "Rapports" };

export default async function ReportsPage() {
  const ctx = await pageCtx("reports");
  return (
    <>
      <PageHeader title="Rapports" sub="Chaque rapport s'exporte en Excel ou en PDF." />
      <ul className="panel divide-y divide-line">
        {reportsFor(ctx.s.role).map((r) => {
          const row = (
            <span className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-5 py-3">
              <span className="num w-10 text-[0.82rem] text-ink-3">{r.code}</span>
              <span className="min-w-56 font-medium">{r.title}</span>
              <span className="text-[0.9rem] text-ink-3">{r.later ?? r.summary}</span>
            </span>
          );
          return <li key={r.code}>{r.later ? <div className="opacity-60">{row}</div> : <Link href={r.href ?? `/rapports/${r.code}`} className="block hover:bg-layer-2/60">{row}</Link>}</li>;
        })}
      </ul>
    </>
  );
}
