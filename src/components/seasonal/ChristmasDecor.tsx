import type { CSSProperties, ReactNode } from "react";
import { CHRISTMAS_MODE, fx } from "@/config/christmas.config";
import ChristmasScene from "./ChristmasScene";
import { CandyCane, GiftBox, Holly, Ornament, SantaClaus, SantaHat, Snowman, XmasTree } from "./ChristmasArt";

const HAT_CSS = `/* ===== Animated Santa hat (bounce + sparkles) =====
   Paste at the END of your existing christmas CSS file (must load AFTER old hat rules). */

/* trim container must not clip the jump / sparkles */
.ik-xmas-trim { overflow: visible !important; }

/* wrapper: old class (position:absolute) wins; otherwise relative */
:where(.ik-hat-fx) {
  position: relative;
  display: inline-block;
  pointer-events: none;
  overflow: visible;
}

/* bigger hat (1.35x) */
.ik-hat-fx {
  scale: 1;
  transform-origin: 50% 100%;
  overflow: visible !important;
}

/* the bouncing layer: a plain span, so no old svg rules can interfere */
.ik-hat-bounce {
  display: block;
  width: 100%;
  height: 100%;
  transform-origin: 50% 100%;
  animation: ik-hat-jump 1.4s cubic-bezier(0.3, 0.6, 0.4, 1) infinite !important;
  will-change: transform;
}

.ik-hat-fx__svg {
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.25));
  animation: none !important;
}

@keyframes ik-hat-jump {
  0%   { transform: translateY(0) rotate(-4deg) scale(1.04, 0.96); }
  25%  { transform: translateY(-5px) rotate(-6deg) scale(0.98, 1.04); }
  45%  { transform: translateY(-8px) rotate(5deg) scale(1); }
  65%  { transform: translateY(-3px) rotate(-3deg) scale(1); }
  80%  { transform: translateY(0) rotate(0deg) scale(1.05, 0.95); }
  100% { transform: translateY(0) rotate(-4deg) scale(1.04, 0.96); }
}

/* gold 4-point star sparkles */
.ik-hat-spark {
  position: absolute;
  left: 50%;
  top: 20%;
  width: var(--size, 8px);
  height: var(--size, 8px);
  margin: -4px 0 0 -4px;
  background: linear-gradient(135deg, #fffbe0, #ffd54a 60%, #ffb300);
  clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
  opacity: 0;
  animation: ik-hat-spark 1.4s ease-out var(--delay, 0s) infinite;
}

@keyframes ik-hat-spark {
  0%,
  28% {
    opacity: 0;
    transform: translate(0, 0) scale(0.2) rotate(0deg);
  }
  40% {
    opacity: 1;
    transform: translate(calc(var(--dx) * 0.35), calc(var(--dy) * 0.35)) scale(1.3) rotate(60deg);
  }
  100% {
    opacity: 0;
    transform: translate(var(--dx), calc(var(--dy) + 14px)) scale(0.1) rotate(220deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ik-hat-bounce, .ik-hat-spark { animation: none !important; }
  .ik-hat-spark { display: none; }
}
`;

/** Mounted once in the root layout: snow, Santa's sleigh, string lights, popup. */
export function ChristmasDecor() {
  if (!CHRISTMAS_MODE) return null;
  return (
    <>
      {/* hat animation CSS is injected here so it can never be "not imported" */}
      <style dangerouslySetInnerHTML={{ __html: HAT_CSS }} />
      <ChristmasScene />
    </>
  );
}

export function ChristmasGreeting({ compact = false }: { compact?: boolean }) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <div className={compact ? "ik-christmas-greeting ik-christmas-greeting--compact" : "ik-christmas-greeting"}>
      <span aria-hidden="true">🎅</span>
      <span>Merry Christmas</span>
      <span aria-hidden="true">🎄</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Animated Santa hat: bounces, squashes & throws sparkles             */
/* ------------------------------------------------------------------ */

/** [dx, dy, delay, size] - direction each sparkle flies off to */
const SPARKS = [
  ["-30px", "-34px", "0s", "9px"],
  ["26px", "-38px", ".12s", "11px"],
  ["-44px", "-8px", ".24s", "7px"],
  ["42px", "-14px", ".08s", "8px"],
  ["-12px", "-48px", ".3s", "7px"],
  ["10px", "-52px", ".18s", "9px"],
  ["-38px", "-26px", ".36s", "6px"],
  ["36px", "-30px", ".28s", "6px"],
] as const;

/**
 * Bouncing Santa hat that throws sparkles. Pass the old positioning class
 * (e.g. "ik-xmas-hat" / "ik-xmas-logo-hat") as className so placement stays the same.
 */
function HatFx({ className = "" }: { className?: string }) {
  return (
    <span className={`ik-hat-fx ${className}`} aria-hidden="true">
      <span className="ik-hat-bounce">
        <SantaHat className="ik-hat-fx__svg" />
      </span>
      {SPARKS.map(([dx, dy, delay, size], i) => (
        <i
          key={i}
          className="ik-hat-spark"
          style={{ "--dx": dx, "--dy": dy, "--delay": delay, "--size": size } as CSSProperties}
        />
      ))}
    </span>
  );
}

/* Snow-cap drifts (two layers so the edge has depth). */
const CAP_BACK =
  "M0 0H300V10Q290 24 279 11Q271 28 263 13Q251 34 239 12Q231 22 223 13Q214 30 204 11Q190 32 175 10Q167 36 159 12Q147 30 135 13Q121 22 107 10Q96 34 85 10Q78 28 70 13Q58 32 47 12Q40 34 33 12Q24 22 14 13Q7 26 0 12Z";
const CAP_FRONT =
  "M0 0H300V7Q288 21 276 10Q268 19 261 7Q248 17 236 8Q228 19 221 10Q208 19 194 8Q186 33 178 10Q170 19 163 8Q156 29 148 7Q138 17 127 8Q116 29 104 8Q96 25 87 8Q78 23 70 9Q62 33 53 7Q46 23 38 10Q24 27 11 10Q6 27 0 9Z";

/**
 * Festive trim for a product-card IMAGE container (the container must be
 * `position: relative`): snow cap, twinkling lights, animated Santa hat on the
 * wishlist heart and a candy-cane stripe along the bottom edge.
 */
export function ChristmasCardTrim({ hat = true }: { hat?: boolean }) {
  if (!fx("productCardTrim")) return null;
  return (
    <span className="ik-xmas-trim" aria-hidden="true">
      <svg className="ik-xmas-snowcap" viewBox="0 0 300 36" preserveAspectRatio="none" focusable="false">
        <path d={CAP_BACK} fill="#cfe0f3" />
        <path d={CAP_FRONT} fill="#ffffff" />
      </svg>
      <span className="ik-xmas-bulbs">
        <i /><i /><i /><i /><i /><i /><i />
      </span>
      {hat && <HatFx className="ik-xmas-hat" />}
    </span>
  );
}

/** Animated Santa hat to perch on a logo / avatar (parent must be position: relative). */
export function ChristmasLogoHat({ className = "" }: { className?: string }) {
  if (!CHRISTMAS_MODE) return null;
  return <HatFx className={`ik-xmas-logo-hat ${className}`} />;
}

/** Wavy snow divider used between page sections. */
export function ChristmasSnowDivider({ flip = false }: { flip?: boolean }) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <div className={`ik-xmas-divider ${flip ? "ik-xmas-divider--flip" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 1200 40" preserveAspectRatio="none" focusable="false">
        <path d="M0 40V22Q40 4 90 20T190 18T290 22T390 16T490 22T590 14T690 22T790 17T890 22T990 15T1090 21T1200 18V40Z" fill="#fff" />
      </svg>
    </div>
  );
}

/** Snowy hills + tree, snowman, Santa and gifts. Sits above the page footers. */
export function ChristmasFooterScene() {
  if (!CHRISTMAS_MODE) return null;
  return (
    <div className="ik-xmas-footer-scene" aria-hidden="true">
      <div className="ik-xmas-footer-sky">
        <XmasTree className="ik-xf ik-xf-tree1" />
        <Snowman className="ik-xf ik-xf-snowman" />
        <GiftBox className="ik-xf ik-xf-gift1" />
        <SantaClaus className="ik-xf ik-xf-santa" />
        <GiftBox className="ik-xf ik-xf-gift2" />
        <CandyCane className="ik-xf ik-xf-cane" />
        <XmasTree className="ik-xf ik-xf-tree2" />
      </div>
      <svg className="ik-xmas-hills" viewBox="0 0 1200 60" preserveAspectRatio="none" focusable="false">
        <path d="M0 60V30Q150 6 300 26T600 22T900 28T1200 14V60Z" fill="#c4d9ee" />
        <path d="M0 60V40Q180 18 360 36T720 32T1040 38T1200 28V60Z" fill="#eaf3fb" />
      </svg>
      <p className="ik-xmas-footer-wish">
        <Ornament className="ik-xmas-wish-orn" /> Merry Christmas &amp; Happy New Year from the IndieKonnect family{" "}
        <Holly className="ik-xmas-wish-holly" />
      </p>
    </div>
  );
}

/** Slim red greeting ribbon for cart / checkout / listing pages. */
export function ChristmasRibbon({ children }: { children?: ReactNode }) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <div className="ik-xmas-ribbon" role="note">
      <SantaHat aria-hidden="true" />
      <span>{children ?? "Merry Christmas from IndieKonnect! 🎄 Wishing you joy, warmth and wonderful gifts."}</span>
      <GiftBox aria-hidden="true" />
    </div>
  );
}

/** Santa greeting card for the distributor dashboard. */
export function ChristmasWelcome({ name }: { name?: string }) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <div className="ik-xmas-welcome" role="note">
      <SantaClaus aria-hidden="true" />
      <div>
        <strong>Ho Ho Ho{name ? `, ${name}` : ""}! 🎅</strong>
        <span>Merry Christmas from all of us at IndieKonnect. Wishing you and your team a season full of growth and joy.</span>
      </div>
    </div>
  );
}
