"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { NEW_YEAR, NY_TEXT, fx } from "@/config/newyear.config";
import { Sparkle } from "./NewYearArt";
import NewYearIntro from "./NewYearIntro";
import NewYearMusic from "./NewYearMusic";
import { useShow } from "./useShow";
import { createFireworks, fitCanvas } from "./fireworks";
import NewYearApiCard from "./NewYearApiCard";
import { Balloons, Bulbs } from "./NewYearParty";

/**
 * full  → whole-screen show (home, order success)
 * sides → small bursts in the two side margins only, so products and forms stay clear
 * off   → money pages stay calm
 */
type Mode = "full" | "sides" | "off";
const OFF = ["/checkout", "/payment-result"];
const FULL = ["/order-confirmation"];

/* ── Crackers, sky shots and cursor sparkles on one canvas ── */
function Sky({ mode }: { mode: Mode }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const show = createFireworks(ctx);
    let { w, h } = fitCanvas(canvas, ctx);
    let raf = 0;
    let last = 0;
    let nextBurst = 0.2;
    let lastMove = 0;
    let side = 0;

    const launch = (x: number, y0: number, y: number, size: number) => {
      if (fx("skyshots") && (!fx("fireworks") || Math.random() < 0.95)) show.rocket(x, y0, y, size);
      else if (fx("fireworks")) show.burst(x, y, size);
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      // The welcome scene covers the page and runs its own show.
      const covered = document.querySelector(".ik-ny-intro");

      if (!covered && mode !== "off" && (nextBurst -= dt) <= 0) {
        const mobile = w < 640;
        if (mode === "full") {
          const volley = Math.random() < 0.5 ? 6 : 4;
          for (let i = 0; i < volley; i++) {
            launch(w * (0.06 + Math.random() * 0.88), h + i * 60, h * (0.12 + Math.random() * 0.4), mobile ? 0.55 : 0.85);
          }
          nextBurst = 0.4 + Math.random() * 0.4;
        } else {
          // Left and right take turns.
          side = 1 - side;
          const edge = mobile ? 0.04 : 0.03 + Math.random() * 0.07;
          launch(w * (side ? 1 - edge : edge), h, h * (0.18 + Math.random() * 0.5), mobile ? 0.36 : 0.62);
          nextBurst = 0.25 + Math.random() * 0.3;
        }
      }

      show.step(dt);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || performance.now() - lastMove < 25) return;
      lastMove = performance.now();
      show.trail(e.clientX, e.clientY);
    };
    const onResize = () => ({ w, h } = fitCanvas(canvas, ctx));
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };

    onVisibility();
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    if (fx("cursorSparkles") && mode === "full") window.addEventListener("pointermove", onMove, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [mode]);

  return <canvas ref={ref} className={`ik-ny-canvas ik-ny-canvas--${mode}`} aria-hidden="true" />;
}

/* ── Midnight celebration: opens for a tab that is open at 00:00 ──── */
function Midnight() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const target = new Date(NEW_YEAR, 0, 1).getTime();
    if (Date.now() >= target) return;
    // Checked every second so a sleeping laptop still catches up.
    const id = window.setInterval(() => {
      if (Date.now() >= target) {
        window.clearInterval(id);
        setOpen(true);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useShow(ref, open, { rate: 0.28, rockets: 0.6, power: 1.2 });

  if (!open) return null;

  return (
    <div className="ik-ny-midnight" role="dialog" aria-modal="true" aria-label={NY_TEXT.midnight.title}>
      <canvas ref={ref} aria-hidden="true" />
      <div className="ik-ny-midnight-card">
        <Sparkle className="ik-ny-midnight-star" />
        <h2>{NY_TEXT.midnight.title}</h2>
        <p>{NY_TEXT.midnight.body}</p>
        <button type="button" autoFocus onClick={() => setOpen(false)}>
          {NY_TEXT.midnight.button}
        </button>
      </div>
    </div>
  );
}

export default function NewYearScene() {
  const pathname = (usePathname() || "/").replace(/\/+$/, "") || "/";
  const mode: Mode = OFF.some((p) => pathname.startsWith(p)) ? "off" : FULL.includes(pathname) ? "full" : "sides";

  return (
    <div className="ik-ny-scene">
      <Bulbs count={48} className="ik-ny-bulbs--top" />
      {mode !== "off" && <Balloons count={14} spread={6} className="ik-ny-balloons--page" />}
      {(fx("fireworks") || fx("skyshots") || fx("cursorSparkles")) && <Sky mode={mode} />}
      {fx("apiGreetings") && <NewYearApiCard />}
      {fx("intro") && <NewYearIntro auto={mode !== "off"} />}
      {fx("tune") && mode !== "off" && <NewYearMusic />}
      {fx("midnightCelebration") && <Midnight />}
    </div>
  );
}
