"use client";
import { useMemo, useRef, useState } from "react";

export interface TrendPoint { date: string; label: string; value: number }

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function compact(v: number) {
  if (v >= 1e9) return `${(v / 1e9).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Md`;
  if (v >= 1e6) return `${(v / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M`;
  if (v >= 1e3) return `${(v / 1e3).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} k`;
  return v.toLocaleString("fr-FR");
}

/** Courbe d'une série (ligne 2 px + voile 10 %), réticule et infobulle au survol. */
export default function TrendChart({ points, format, color = "#155238", height = 240, ariaLabel }: {
  points: TrendPoint[]; format: (v: number) => string; color?: string; height?: number; ariaLabel: string;
}) {
  const W = 760, H = height, L = 52, R = 16, T = 16, B = 30;
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const { max, path, area, xs, ys } = useMemo(() => {
    const max = niceMax(Math.max(...points.map((p) => p.value), 1));
    const xs = points.map((_, i) => L + (i / Math.max(1, points.length - 1)) * (W - L - R));
    const ys = points.map((p) => T + (1 - p.value / max) * (H - T - B));
    const path = xs.map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)},${ys[i].toFixed(1)}`).join("");
    const area = `${path}L${xs[xs.length - 1]},${H - B}L${xs[0]},${H - B}Z`;
    return { max, path, area, xs, ys };
  }, [points, H]);

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    xs.forEach((v, i) => { if (Math.abs(v - x) < Math.abs(xs[best] - x)) best = i; });
    setHover(best);
  };
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const every = Math.ceil(points.length / 6);

  return (
    <div className="relative">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full touch-none select-none" role="img" aria-label={ariaLabel}
        onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => {
          const y = T + (1 - t) * (H - T - B);
          return (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y} y2={y} stroke={t === 0 ? "#cfd5d0" : "#eef0ed"} />
              <text x={L - 10} y={y + 4} textAnchor="end" fontSize="11" fill="#66706b" className="num">{compact(max * t)}</text>
            </g>
          );
        })}
        {points.map((p, i) => (i % every === 0 || i === points.length - 1) && (
          <text key={p.date} x={xs[i]} y={H - 8} textAnchor="middle" fontSize="11" fill="#66706b">{p.label}</text>
        ))}
        <defs><linearGradient id={`fill-${color.slice(1)}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity="0.14" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        <path d={area} fill={`url(#fill-${color.slice(1)})`} />
        <path d={path} fill="none" stroke={color} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={xs[xs.length - 1]} cy={ys[ys.length - 1]} r="4" fill={color} stroke="#ffffff" strokeWidth="2" />
        {hover !== null && (
          <g>
            <line x1={xs[hover]} x2={xs[hover]} y1={T} y2={H - B} stroke="#17201c" strokeOpacity="0.18" />
            <circle cx={xs[hover]} cy={ys[hover]} r="5" fill={color} stroke="#ffffff" strokeWidth="2" />
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-2 z-10 -translate-x-1/2 rounded-[var(--radius-ui)] bg-layer px-3 py-2 text-xs shadow-[var(--shadow-lift)]"
          style={{ left: `${(xs[hover] / W) * 100}%` }}>
          <div className="text-ink-3">{points[hover].date}</div>
          <div className="num mt-0.5 text-sm font-semibold text-ink">{format(points[hover].value)}</div>
        </div>
      )}
    </div>
  );
}
