"use client";

import { useEffect, useRef } from "react";
import { fx } from "@/config/newyear.config";
import { createFireworks } from "./fireworks";

/** Sky shots behind the content of a greeting banner. Runs only while on screen. */
export default function BannerSky({ rate = 0.8, power = 0.6 }: { rate?: number; power?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !fx("skyshots")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const show = createFireworks(ctx);
    let w = 0;
    let h = 0;
    let raf = 0;
    let last = 0;
    let next = 0.1;
    let side = 0;

    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      if ((next -= dt) <= 0) {
        side = 1 - side;
        const x = w * (side ? 0.66 + Math.random() * 0.3 : 0.04 + Math.random() * 0.3);
        const small = Math.min(1, Math.max(0.3, h / 520));
        show.rocket(x, h, h * (0.18 + Math.random() * 0.32), power * small);
        next = rate * (0.7 + Math.random() * 0.6);
      }
      ctx.clearRect(0, 0, w, h);
      show.step(dt);
    };

    size();
    const watch = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      last = 0;
      if (entry.isIntersecting) {
        size();
        raf = requestAnimationFrame(frame);
      }
    });
    watch.observe(canvas);
    window.addEventListener("resize", size);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", size);
    };
  }, [rate, power]);

  return <canvas ref={ref} className="ik-ny-bannersky" aria-hidden="true" />;
}
