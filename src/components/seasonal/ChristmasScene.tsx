"use client";

import { useEffect, useRef, useState } from "react";
import { CHRISTMAS_MODE, fx } from "@/config/christmas.config";
import ChristmasAudio from "./ChristmasAudio";
import { SantaClaus, SantaSleigh } from "./ChristmasArt";

/* -------------------------------------------------------------------------- */
/* Snow + cursor sparkles (one shared <canvas>, pointer-events: none)          */
/* -------------------------------------------------------------------------- */

type Flake = { x: number; y: number; r: number; vy: number; sway: number; phase: number; o: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; s: number; c: string };

const SPARK_COLORS = ["#ffd75a", "#ffffff", "#ff7b86", "#7be0ac"];

function SnowCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const ctx: CanvasRenderingContext2D = context;

    const snowOn = fx("snow");
    const sparkOn = fx("cursorSparkles");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0;
    let h = 0;
    let raf = 0;
    let last = 0;
    let flakes: Flake[] = [];
    const sparks: Spark[] = [];

    const makeFlake = (spawnTop: boolean): Flake => {
      const r = 0.65 + Math.pow(Math.random(), 2) * 4.2;
      return {
        x: Math.random() * w,
        y: spawnTop ? -10 : Math.random() * h,
        r,
        vy: 35 + r * 19 + Math.random() * 23, // px / second
        sway: 8 + Math.random() * 18,
        phase: Math.random() * Math.PI * 2,
        o: 0.55 + Math.random() * 0.4,
      };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = snowOn ? Math.round(Math.min(w < 640 ? 95 : 230, Math.max(55, (w * h) / 6500))) : 0;
      if (flakes.length > target) flakes = flakes.slice(0, target);
      while (flakes.length < target) flakes.push(makeFlake(false));
      if (reduce) drawStatic();
    };

    // Cached soft snow sprites: bright cores, feathered edges and depth.
    const sprites = [0, 1, 2].map((layer) => {
      const sprite = document.createElement("canvas");
      sprite.width = sprite.height = 48;
      const c = sprite.getContext("2d");
      if (!c) return sprite;
      const halo = c.createRadialGradient(24, 24, 0, 24, 24, 23);
      halo.addColorStop(0, "rgba(255,255,255,1)");
      halo.addColorStop(.32, "rgba(255,255,255,.98)");
      halo.addColorStop(.52, layer === 2 ? "rgba(223,237,255,.65)" : "rgba(154,189,218,.55)");
      halo.addColorStop(1, "rgba(172,204,230,0)");
      c.fillStyle = halo;
      c.fillRect(0, 0, 48, 48);
      return sprite;
    });
    const drawFlake = (f: Flake) => {
      ctx.globalAlpha = f.o;
      const size = f.r * 4.4 + 3;
      ctx.drawImage(sprites[f.r > 3.3 ? 2 : f.r > 1.8 ? 1 : 0], f.x - size / 2, f.y - size / 2, size, size * 1.12);
    };

    const drawSpark = (p: Spark) => {
      const t = 1 - p.life / p.max;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.fillStyle = p.c;
      const s = p.s * (1 - t * 0.5);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s);
      ctx.quadraticCurveTo(p.x, p.y, p.x + s, p.y);
      ctx.quadraticCurveTo(p.x, p.y, p.x, p.y + s);
      ctx.quadraticCurveTo(p.x, p.y, p.x - s, p.y);
      ctx.quadraticCurveTo(p.x, p.y, p.x, p.y - s);
      ctx.fill();
    };

    function drawStatic() {
      ctx.clearRect(0, 0, w, h);
      flakes.forEach(drawFlake);
      ctx.globalAlpha = 1;
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);

      for (const f of flakes) {
        f.phase += dt * 0.9;
        f.y += f.vy * dt;
        f.x += (12 + Math.sin(f.phase) * f.sway + Math.sin(now / 2400) * 19) * dt;
        if (f.y > h + 10) Object.assign(f, makeFlake(true));
        if (f.x > w + 10) f.x = -10;
        else if (f.x < -10) f.x = w + 10;
        drawFlake(f);
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life -= dt;
        if (p.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 40 * dt;
        drawSpark(p);
      }
      ctx.globalAlpha = 1;
    };

    let lastMove = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const now = performance.now();
      if (now - lastMove < 28) return;
      lastMove = now;
      if (sparks.length > 60) return;
      const max = 0.7 + Math.random() * 0.5;
      sparks.push({
        x: e.clientX + (Math.random() - 0.5) * 6,
        y: e.clientY + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 36,
        vy: -8 + Math.random() * 26,
        life: max,
        max,
        s: 3 + Math.random() * 4,
        c: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
      });
    };

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf && !reduce) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    };

    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    if (!reduce) {
      if (!document.hidden) raf = requestAnimationFrame(frame);
      if (sparkOn && window.matchMedia("(pointer: fine)").matches) {
        window.addEventListener("pointermove", onMove, { passive: true });
      }
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={ref} className="ik-xmas-canvas" aria-hidden="true" />;
}

/* -------------------------------------------------------------------------- */
/* String lights                                                              */
/* -------------------------------------------------------------------------- */

const BULB_LAYERS: { id: string; color: string; xs: number[] }[] = [
  { id: "red", color: "#ff3d4f", xs: [24, 192] },
  { id: "gold", color: "#ffd24a", xs: [48, 216] },
  { id: "green", color: "#35d68a", xs: [72, 144] },
  { id: "blue", color: "#4fa8ff", xs: [96, 168] },
];

// The wire is a quadratic curve per 120px: y = 3 + 24·u·(1−u), u = (x mod 120) / 120.
const sagY = (x: number) => {
  const u = (x % 120) / 120;
  return 3 + 24 * u * (1 - u);
};

function Lights() {
  return (
    <svg className="ik-xmas-lights" width="100%" height="30" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="ik-wire" width="120" height="30" patternUnits="userSpaceOnUse">
          <path d="M0 3Q60 15 120 3" stroke="#1f5a40" strokeWidth="1.6" fill="none" />
        </pattern>
        {BULB_LAYERS.map((l) => (
          <pattern key={l.id} id={`ik-bulb-${l.id}`} width="240" height="30" patternUnits="userSpaceOnUse">
            {l.xs.map((x) => {
              const y = sagY(x) - 0.5;
              return (
                <g key={x}>
                  <rect x={x - 1.8} y={y} width="3.6" height="3.6" rx="1" fill="#2c6b4d" />
                  <ellipse cx={x} cy={y + 8.4} rx="9" ry="9" fill={l.color} fillOpacity=".22" />
                  <ellipse cx={x} cy={y + 8} rx="3.4" ry="4.8" fill={l.color} />
                  <ellipse cx={x - 1} cy={y + 6.4} rx="1" ry="1.7" fill="#fff" fillOpacity=".75" />
                </g>
              );
            })}
          </pattern>
        ))}
      </defs>
      <rect width="100%" height="30" fill="url(#ik-wire)" />
      {BULB_LAYERS.map((l) => (
        <rect key={l.id} className={`ik-bulb-layer ik-bulb-layer--${l.id}`} width="100%" height="30" fill={`url(#ik-bulb-${l.id})`} />
      ))}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Santa greeting popup                                                       */
/* -------------------------------------------------------------------------- */

const POPUP_KEY = "ik-xmas-popup-seen";

function SantaPopup() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(POPUP_KEY) === "1";
    } catch {
      /* storage can be blocked – just show once per page load */
    }
    if (seen) return;
    const show = window.setTimeout(() => setOpen(true), 2600);
    return () => window.clearTimeout(show);
  }, []);

  useEffect(() => {
    if (!open) return;
    try {
      sessionStorage.setItem(POPUP_KEY, "1");
    } catch {
      /* ignore */
    }
    const hide = window.setTimeout(() => setOpen(false), 9000);
    return () => window.clearTimeout(hide);
  }, [open]);

  if (!open) return null;

  return (
    <div className="ik-xmas-popup" role="status" aria-live="polite">
      <SantaClaus className="ik-xmas-popup-santa" />
      <div className="ik-xmas-popup-copy">
        <strong>Ho Ho Ho! 🎅</strong>
        <span>Merry Christmas from IndieKonnect. Gifts, joy and festive finds await you!</span>
      </div>
      <button type="button" className="ik-xmas-popup-close" aria-label="Close Christmas greeting" onClick={() => setOpen(false)}>
        ×
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Whole scene                                                                */
/* -------------------------------------------------------------------------- */

function Scene() {
  return (
    <div className="ik-xmas-scene">
      {fx("welcomeAudio") && <ChristmasAudio />}
      {fx("lights") && <Lights />}
      {fx("santaSleigh") && (
        <div className="ik-xmas-sky" aria-hidden="true">
          <div className="ik-xmas-sleigh">
            <div className="ik-xmas-sleigh-bob">
              <img
                src="/christmas/santa-sleigh.gif"
                alt=""
                style={{
                  width: "clamp(200px, 32vw, 390px)",
                  maxWidth: "390px",
                  maxHeight: "215px",
                  height: "auto",
                  display: "block",
                  objectFit: "contain",
                  pointerEvents: "none",
                  userSelect: "none",
                }}
              />
            </div>
          </div>
        </div>
      )}
      {(fx("snow") || fx("cursorSparkles")) && <SnowCanvas />}
      {fx("santaPopup") && <SantaPopup />}
    </div>
  );
}

export default function ChristmasScene() {
  if (!CHRISTMAS_MODE) return null;
  return <Scene />;
}
