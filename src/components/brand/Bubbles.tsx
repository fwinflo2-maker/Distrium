"use client";
import { useEffect, useRef } from "react";

/**
 * Particules : bulles de gazéification qui montent en oscillant, s'écartent du curseur
 * et éclatent en haut. Canvas 2D, pause hors écran, densité réduite si moins d'animations.
 */
export default function Bubbles({ className = "", density = 1, tone = "light" }: { className?: string; density?: number; tone?: "light" | "brass" }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    type B = { x: number; y: number; r: number; vy: number; amp: number; f: number; ph: number; a: number; brass: boolean; pop: number };
    let w = 0, h = 0, list: B[] = [], raf = 0, visible = true;
    const mouse = { x: -9999, y: -9999 };

    const spawn = (anywhere: boolean): B => {
      const r = Math.random() < 0.82 ? 0.8 + Math.random() * 2.2 : 3 + Math.random() * 4.5;
      return {
        x: Math.random() * w, y: anywhere ? Math.random() * h : h + r + Math.random() * 40, r,
        vy: (0.18 + Math.random() * 0.45) * (0.6 + r / 5), amp: 0.3 + Math.random() * 0.9, f: 0.008 + Math.random() * 0.02,
        ph: Math.random() * Math.PI * 2, a: 0.25 + Math.random() * 0.5, brass: tone === "brass" ? Math.random() < 0.6 : Math.random() < 0.18, pop: 0,
      };
    };
    const resize = () => {
      const rect = c.getBoundingClientRect();
      w = rect.width; h = rect.height;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.round(((w * h) / 9000) * density * (reduced ? 0.35 : 1));
      list = Array.from({ length: Math.min(target, 260) }, () => spawn(true));
    };
    const ro = new ResizeObserver(resize);
    ro.observe(c);
    resize();

    const onMove = (e: PointerEvent) => { const r = c.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; };
    const onLeave = () => { mouse.x = mouse.y = -9999; };
    window.addEventListener("pointermove", onMove);
    document.addEventListener("pointerleave", onLeave);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(c);

    let t = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (!visible) return;
      t += 1;
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (b.pop > 0) {
          b.pop += 1;
          const k = b.pop / 14;
          g.strokeStyle = `rgba(233,226,208,${(1 - k) * b.a})`;
          g.lineWidth = 0.8;
          g.beginPath(); g.arc(b.x, b.y, b.r * (1 + k * 1.8), 0, Math.PI * 2); g.stroke();
          if (b.pop > 14) list[i] = spawn(false);
          continue;
        }
        b.y -= b.vy * (reduced ? 0.4 : 1);
        b.x += Math.sin(t * b.f + b.ph) * b.amp * 0.35;
        const dx = b.x - mouse.x, dy = b.y - mouse.y, d2 = dx * dx + dy * dy;
        if (d2 < 110 * 110) { const d = Math.sqrt(d2) || 1, push = (1 - d / 110) * 1.6; b.x += (dx / d) * push; b.y += (dy / d) * push; }
        const fade = Math.min(1, b.y / (h * 0.18));
        if (b.y < -b.r || (b.y < h * 0.12 && Math.random() < 0.004)) { b.pop = 1; continue; }
        const alpha = b.a * Math.max(0, fade);
        if (b.r > 2.6) {
          // grosse bulle : contour + reflet
          g.strokeStyle = b.brass ? `rgba(208,170,104,${alpha})` : `rgba(214,236,222,${alpha * 0.8})`;
          g.lineWidth = 1;
          g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.stroke();
          g.fillStyle = `rgba(255,255,255,${alpha * 0.7})`;
          g.beginPath(); g.arc(b.x - b.r * 0.35, b.y - b.r * 0.38, b.r * 0.22, 0, Math.PI * 2); g.fill();
        } else {
          g.fillStyle = b.brass ? `rgba(208,170,104,${alpha})` : `rgba(214,236,222,${alpha})`;
          g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
        }
      }
    };
    draw();

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [density, tone]);

  return <canvas ref={ref} aria-hidden className={`pointer-events-none ${className}`} />;
}
