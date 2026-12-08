"use client";
import { useRef } from "react";

/** Signature tactile ; remonte une image PNG (ou null après effacement). */
export default function Signature({ onChange }: { onChange: (data: string | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const point = (e: React.PointerEvent) => {
    const c = canvas.current!, r = c.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height] as const;
  };
  const down = (e: React.PointerEvent) => {
    drawing.current = true;
    canvas.current!.setPointerCapture(e.pointerId);
    const g = canvas.current!.getContext("2d")!;
    g.lineWidth = 3;
    g.lineCap = "round";
    g.strokeStyle = "#10291e";
    g.beginPath();
    g.moveTo(...point(e));
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const g = canvas.current!.getContext("2d")!;
    g.lineTo(...point(e));
    g.stroke();
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    onChange(canvas.current!.toDataURL("image/png"));
  };
  const clear = () => {
    const c = canvas.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    onChange(null);
  };
  return (
    <div>
      <canvas ref={canvas} width={600} height={200} aria-label="Zone de signature du client" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="w-full touch-none rounded-[var(--radius-ui)] border border-line bg-white" />
      <button type="button" onClick={clear} className="btn btn-ghost !min-h-9">Effacer la signature</button>
    </div>
  );
}
