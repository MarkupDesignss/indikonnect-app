import { useEffect, type RefObject } from "react";
import { createFireworks, fitCanvas } from "./fireworks";

type Options = {
  /** Average seconds between launches. */
  rate: number;
  /** Share of launches that are sky shots (0 to 1). */
  rockets: number;
  power: number;
  /** Additive glow, for dark backgrounds only. */
  glow?: boolean;
  /** Stop launching after this many seconds. */
  seconds?: number;
};

/** Runs a continuous cracker and sky-shot show on a full-screen canvas. */
export function useShow(ref: RefObject<HTMLCanvasElement | null>, active: boolean, opts: Options) {
  const { rate, rockets, power, glow, seconds } = opts;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!active || !canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const show = createFireworks(ctx);
    let { w, h } = fitCanvas(canvas, ctx);
    let raf = 0;
    let last = 0;
    let next = 0.2;
    let age = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      age += dt;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = glow ? "lighter" : "source-over";
      if ((!seconds || age < seconds) && (next -= dt) <= 0) {
        const size = power * (w < 640 ? 0.7 : 1);
        const x = w * (0.08 + Math.random() * 0.84);
        const y = h * (0.1 + Math.random() * 0.38);
        if (Math.random() < rockets) show.rocket(x, h, y, size);
        else show.burst(x, y, size);
        next = rate * (0.5 + Math.random());
      }
      show.step(dt);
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
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ref, active, rate, rockets, power, glow, seconds]);
}
