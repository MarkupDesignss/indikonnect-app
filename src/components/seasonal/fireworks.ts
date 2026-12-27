/**
 * Canvas skyshots: rockets with spark tails, then peony, willow, palm and ring shells
 * with gravity, air drag, fading trails and crackle. Silent.
 * `glow` adds light up (for dark backgrounds); leave it off over pale pages.
 */
type Spark = {
  x: number; y: number; vx: number; vy: number;
  age: number; life: number; drag: number; gravity: number;
  color: string; size: number; keep: number; trail: number[]; crackle: boolean;
};
type Rocket = { x: number; y: number; vx: number; vy: number; color: string; power: number; trail: number[] };
type Flash = { x: number; y: number; r: number; age: number; color: string };

const DEEP = ["#c2183a", "#e0567c", "#ee829f", "#b8902f", "#6f9282"];
const BRIGHT = ["#ffd98a", "#ffe7b5", "#f5c46b", "#fff4da", "#e9b765"];
const pick = <T,>(list: T[]) => list[(Math.random() * list.length) | 0];
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function createFireworks(ctx: CanvasRenderingContext2D, glow = false) {
  const sparks: Spark[] = [];
  const rockets: Rocket[] = [];
  const flashes: Flash[] = [];
  const palette = glow ? BRIGHT : DEEP;
  const gold = glow ? "#ffd58a" : "#c29a3a";
  const limit = window.innerWidth < 640 ? 900 : 2000;

  const spark = (p: Partial<Spark> & { x: number; y: number }) => {
    if (sparks.length >= limit) return;
    sparks.push({ vx: 0, vy: 0, age: 0, life: 1, drag: 2, gravity: 90, color: gold, size: 2, keep: 6, trail: [], crackle: false, ...p });
  };

  const burst = (x: number, y: number, power = 1) => {
    const kind = pick(["starburst", "starburst", "starburst", "peony", "willow", "palm", "ring"]);
    const color = kind === "willow" ? gold : pick(palette);
    const second = pick(palette);
    const speed = 330 * power;
    flashes.push({ x, y, r: 130 * power, age: 0, color });

    if (kind === "starburst") {
      // Long fine golden rays with glittering tips.
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * Math.PI * 2 + rand(-0.04, 0.04);
        const v = speed * rand(0.45, 1.15);
        spark({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(1.3, 2.1), drag: 1.9, gravity: 60, color: gold, size: 1.3, keep: 18, crackle: i % 3 === 0 });
      }
    } else if (kind === "peony") {
      const n = Math.round(130 * Math.min(1, power + 0.2));
      for (let i = 0; i < n; i++) {
        // Points on a sphere, seen from the front, give a round 3D shell.
        const z = Math.random() * 2 - 1;
        const a = Math.random() * Math.PI * 2;
        const flat = Math.sqrt(1 - z * z) * speed * rand(0.94, 1.06);
        const inner = i % 4 === 0;
        spark({ x, y, vx: Math.cos(a) * flat * (inner ? 0.55 : 1), vy: Math.sin(a) * flat * (inner ? 0.55 : 1),
          life: rand(1.3, 2), color: inner ? second : color, keep: 11, crackle: Math.random() < 0.22 });
      }
    } else if (kind === "willow") {
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * Math.sqrt(Math.random()) * 0.9;
        spark({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(2.2, 3.1), drag: 1.7, gravity: 75, color, size: 1.5, keep: 16 });
      }
    } else if (kind === "palm") {
      for (let arm = 0; arm < 11; arm++) {
        const a = (arm / 11) * Math.PI * 2 + rand(-0.1, 0.1);
        for (let k = 0; k < 6; k++) {
          const v = speed * (0.55 + k * 0.09);
          spark({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: rand(1.6, 2.1), drag: 1.8, gravity: 140, color, size: 2.4, keep: 9, crackle: k === 5 });
        }
      }
    } else {
      const tilt = rand(0.35, 0.8);
      const turn = rand(0, Math.PI);
      for (let i = 0; i < 70; i++) {
        const a = (i / 70) * Math.PI * 2;
        const cx = Math.cos(a) * speed * 0.9;
        const cy = Math.sin(a) * speed * 0.9 * tilt;
        spark({ x, y, vx: cx * Math.cos(turn) - cy * Math.sin(turn), vy: cx * Math.sin(turn) + cy * Math.cos(turn), life: rand(1.3, 1.7), color, keep: 12 });
      }
      for (let i = 0; i < 30; i++) {
        const a = Math.random() * Math.PI * 2;
        spark({ x, y, vx: Math.cos(a) * speed * 0.3, vy: Math.sin(a) * speed * 0.3, life: rand(0.8, 1.3), color: second, crackle: true });
      }
    }
  };

  const line = (trail: number[], color: string, width: number, alpha: number) => {
    const n = trail.length / 2;
    if (n < 2) return;
    ctx.strokeStyle = color;
    // Three strokes, brighter and thicker towards the head.
    for (let part = 0; part < 3; part++) {
      const from = Math.floor((n - 1) * (part / 3));
      const to = Math.floor((n - 1) * ((part + 1) / 3));
      if (to <= from) continue;
      ctx.globalAlpha = alpha * (0.22 + part * 0.36);
      ctx.lineWidth = width * (0.45 + part * 0.3);
      ctx.beginPath();
      ctx.moveTo(trail[from * 2], trail[from * 2 + 1]);
      for (let i = from + 1; i <= to; i++) ctx.lineTo(trail[i * 2], trail[i * 2 + 1]);
      ctx.stroke();
    }
  };

  const dot = (x: number, y: number, r: number, color: string, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  return {
    burst,
    rocket(x: number, y0: number, top: number, power = 1) {
      const gravity = 380;
      const vy = -Math.sqrt(2 * gravity * Math.max(80, y0 - top));
      rockets.push({ x, y: y0, vx: rand(-25, 25), vy, color: pick(palette), power, trail: [] });
    },
    trail(x: number, y: number) {
      spark({ x, y, vx: rand(-20, 20), vy: rand(-20, 20), life: 0.6, size: 1.6, keep: 3 });
    },
    step(dt: number) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.globalCompositeOperation = glow ? "lighter" : "source-over";

      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.age += dt;
        if (f.age > 0.3) {
          flashes.splice(i, 1);
          continue;
        }
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
        g.addColorStop(0, glow ? "rgba(255,240,210,.85)" : "rgba(255,200,90,.45)");
        g.addColorStop(1, "rgba(255,180,80,0)");
        ctx.globalAlpha = 1 - f.age / 0.3;
        ctx.fillStyle = g;
        ctx.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
      }

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.vy += 380 * dt;
        r.x += (r.vx + Math.sin(r.y / 22) * 22) * dt;
        r.y += r.vy * dt;
        r.trail.push(r.x, r.y);
        if (r.trail.length > 24) r.trail.splice(0, 2);
        if (Math.random() < 0.9) {
          spark({ x: r.x, y: r.y + 4, vx: rand(-28, 28), vy: rand(20, 90), life: rand(0.25, 0.6), size: 1.3, keep: 3, drag: 3 });
        }
        line(r.trail, gold, 2.8, 1);
        dot(r.x, r.y, 2.4, glow ? "#fff6dc" : r.color, 1);
        if (r.vy > -40) {
          rockets.splice(i, 1);
          burst(r.x, r.y, r.power);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.age += dt;
        if (p.age >= p.life) {
          sparks.splice(i, 1);
          continue;
        }
        const slow = Math.exp(-p.drag * dt);
        p.vx *= slow;
        p.vy = p.vy * slow + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.trail.push(p.x, p.y);
        if (p.trail.length > p.keep * 2) p.trail.splice(0, 2);
        const left = 1 - p.age / p.life;
        const fade = Math.min(1, left * 1.8);
        line(p.trail, p.color, p.size, fade);
        const hot = p.age < 0.18;
        dot(p.x, p.y, p.size * 0.75, hot && glow ? "#ffffff" : p.color, fade);
        if (glow && left > 0.35) dot(p.x, p.y, p.size * 2.4, p.color, 0.1);
        if (p.crackle && left < 0.45 && Math.random() < 0.18) {
          dot(p.x + rand(-7, 7), p.y + rand(-7, 7), rand(1, 2.4), glow ? "#fff3c4" : "#e0a020", 1);
        }
      }
      ctx.restore();
    },
  };
}

/** Sizes a full-screen canvas for the current device pixel ratio. */
export function fitCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h };
}
