"use client";

import { useEffect, useRef } from "react";
import { fx } from "@/config/newyear.config";
import { createFireworks, fitCanvas } from "./fireworks";

/** One-shot celebration (order success). Renders nothing when the theme is off. */
export default function NewYearConfetti() {
  if (!fx("confetti")) return null;
  return <Burst />;
}

function Burst() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const show = createFireworks(ctx);
    const { w, h } = fitCanvas(canvas, ctx);
    let raf = 0;
    let last = 0;
    let next = 0;
    const start = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      if (now - start < 3200 && (next -= dt) <= 0) {
        show.burst(w * (0.12 + Math.random() * 0.76), h * (0.12 + Math.random() * 0.4), w < 640 ? 0.8 : 1.1);
        next = 0.4;
      }
      show.step(dt);
      if (now - start < 5200) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="ik-ny-confetti" aria-hidden="true" />;
}
