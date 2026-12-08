import { Empty } from "@/components/charts/BarList";

export function Panel({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="panel p-6">
      <h2 className="text-[1rem] font-semibold">{title}</h2>
      {sub && <p className="mt-0.5 text-[0.86rem] text-ink-3">{sub}</p>}
      <div className="mt-5">{children}</div>
    </div>
  );
}

export function Table({ head, rows, align }: { head: string[]; rows: React.ReactNode[][]; align?: ("l" | "r")[] }) {
  if (!rows.length) return <Empty />;
  return (
    <div className="-mx-6 -mb-2 overflow-x-auto">
      <table className="w-full text-[0.92rem]">
        <thead>
          <tr className="border-b border-line">
            {head.map((h, i) => <th key={h} scope="col" className={`px-6 pb-2.5 text-[0.8rem] font-medium text-ink-3 ${align?.[i] === "r" ? "text-right" : "text-left"}`}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line transition-colors last:border-b-0 hover:bg-layer-2">
              {r.map((c, j) => <td key={j} className={`px-6 py-3 ${align?.[j] === "r" ? "num text-right" : ""}`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
