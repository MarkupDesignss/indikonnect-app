"use client";

import { useEffect, useRef, useState } from "react";
import { CHRISTMAS_MODE, fx } from "@/config/christmas.config";
import ChristmasAudio from "./ChristmasAudio";
import { SantaClaus } from "./ChristmasArt";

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

/* -------------------------------------------------------------------------- */
/* Flying Santa with a world-space golden star trail                           */
/* -------------------------------------------------------------------------- */

type TrailStar = {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number; size: number; angle: number;
  spin: number; color: string;
};

const TRAIL_COLORS = ["#ffd45c", "#fff4b3", "#ffffff", "#ffb83e"];

function SantaFlight() {
  const sleighRef = useRef<HTMLImageElement>(null);
  const trailRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = trailRef.current;
    const sleigh = sleighRef.current;
    if (!canvas || !sleigh) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stars: TrailStar[] = [];
    let raf = 0;
    let last = 0;
    let lastX: number | null = null;
    let emit = 0;
    let w = 0;
    let h = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars.length = 0;
      lastX = null;
      emit = 0;
    };

    const drawStar = (p: TrailStar) => {
      const remaining = p.life / p.maxLife;
      const twinkle = 0.78 + Math.sin(p.angle * 5 + p.life * 13) * 0.22;
      const r = p.size * (0.5 + remaining * 0.5);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = Math.min(1, remaining * 2) * twinkle;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 9;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const radius = i % 2 === 0 ? r : r * 0.38;
        const x = Math.cos(a) * radius;
        const y = Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      const bounds = sleigh.getBoundingClientRect();
      const surface = canvas.getBoundingClientRect();
      const centerX = bounds.left + bounds.width / 2;
      const dx = lastX === null ? 0 : centerX - lastX;
      lastX = centerX;
      const direction = Math.sign(dx);
      const moving = Math.abs(dx) > 0.05;
      if (moving && bounds.width > 0 && bounds.height > 0) {
        // The rear edge changes with the actual direction of travel.
        const rearX = (direction > 0 ? bounds.left + bounds.width * 0.10
          : bounds.right - bounds.width * 0.10) - surface.left;
        const rearY = bounds.top + bounds.height * 0.62 - surface.top;
        if (rearX > -15 && rearX < w + 15 && rearY > -15 && rearY < h + 15) {
          emit += dt * 52;
          while (emit >= 1 && stars.length < 110) {
            emit -= 1;
            const maxLife = 0.65 + Math.random() * 0.85;
            stars.push({
              x: rearX + (Math.random() - 0.5) * 13,
              y: rearY + (Math.random() - 0.5) * 24,
              vx: -direction * (12 + Math.random() * 42),
              vy: -18 + Math.random() * 42,
              life: maxLife, maxLife,
              size: 2 + Math.random() * 5.5,
              angle: Math.random() * Math.PI * 2,
              spin: (Math.random() - 0.5) * 3,
              color: TRAIL_COLORS[Math.floor(Math.random() * TRAIL_COLORS.length)],
            });
          }
          if (stars.length >= 110) emit = 0;
        } else emit = 0;
      } else emit = 0;

      ctx.clearRect(0, 0, w, h);
      for (let i = stars.length - 1; i >= 0; i--) {
        const p = stars[i];
        p.life -= dt;
        if (p.life <= 0) { stars.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 12 * dt;
        p.angle += p.spin * dt;
        drawStar(p);
      }
      raf = requestAnimationFrame(frame);
    };

    const sync = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      lastX = null;
      emit = 0;
      stars.length = 0;
      ctx.clearRect(0, 0, w, h);
      if (!motion.matches && !document.hidden) raf = requestAnimationFrame(frame);
    };

    resize();
    sync();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    };
  }, []);

  return (
    <div className="ik-xmas-sky" aria-hidden="true">
      <style>{`
      .ik-xmas-sky .ik-xmas-sleigh.ik-xmas-sleigh-fast-loop {
        position: absolute;
        left: 0;
        right: auto;
        width: max-content;
        opacity: 1;
        animation: ik-xmas-fast-travel 90s linear infinite;
        will-change: transform;
        pointer-events: none;
      }

      .ik-xmas-sleigh-direction {
        animation: ik-xmas-fast-turn 90s steps(1, end) infinite;
        transform-origin: center;
        will-change: transform;
      }

      @keyframes ik-xmas-fast-travel {
        /* 15s forward + 15s reverse + 60s off-screen wait. */
        0%, 33.333333333%, 100% { transform: translate3d(calc(-100% - 24px), 0, 0); }
        16.666666667% { transform: translate3d(calc(100vw + 24px), 0, 0); }
      }

      /* Assumes the source GIF faces right. Swap 1 and -1 if it faces left. */
      @keyframes ik-xmas-fast-turn {
        0% { transform: scaleX(1); }
        16.666666667% { transform: scaleX(-1); }
        33.333333333%, 100% { transform: scaleX(1); }
      }

      @media (prefers-reduced-motion: reduce) {
        .ik-xmas-sky .ik-xmas-sleigh.ik-xmas-sleigh-fast-loop {
          animation: none;
          display: none;
        }
        .ik-xmas-sleigh-direction { animation: none; }
      }
    `}</style>
      <canvas
        ref={trailRef}
        aria-hidden="true"
        style={{
          position: "fixed", inset: 0, width: "100%", height: "100%",
          display: "block", pointerEvents: "none", userSelect: "none",
        }}
      />
      <div className="ik-xmas-sleigh ik-xmas-sleigh-fast-loop">
        <div className="ik-xmas-sleigh-direction">
          <div className="ik-xmas-sleigh-bob">
            <img
              ref={sleighRef}
              src="/christmas/santa-sleigh.gif"
              alt=""
              style={{
                width: "clamp(200px, 32vw, 390px)",
                maxWidth: "450px",
                maxHeight: "400px",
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
    </div>
  );
}

function Scene() {
  return (
    <div className="ik-xmas-scene">
      {fx("welcomeAudio") && <ChristmasAudio />}
      {fx("lights") && <Lights />}
      {fx("santaSleigh") && (
        <SantaFlight />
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
