import type { ReactNode } from "react";
import { CHRISTMAS_MODE, fx } from "@/config/christmas.config";
import ChristmasScene from "./ChristmasScene";
import { CandyCane, GiftBox, Holly, Ornament, SantaClaus, SantaHat, Snowman, XmasTree } from "./ChristmasArt";

/** Mounted once in the root layout: snow, Santa's sleigh, string lights, popup. */
export function ChristmasDecor() {
  if (!CHRISTMAS_MODE) return null;
  return <ChristmasScene />;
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

/* Snow-cap drifts (two layers so the edge has depth). */
const CAP_BACK =
  "M0 0H300V10Q290 24 279 11Q271 28 263 13Q251 34 239 12Q231 22 223 13Q214 30 204 11Q190 32 175 10Q167 36 159 12Q147 30 135 13Q121 22 107 10Q96 34 85 10Q78 28 70 13Q58 32 47 12Q40 34 33 12Q24 22 14 13Q7 26 0 12Z";
const CAP_FRONT =
  "M0 0H300V7Q288 21 276 10Q268 19 261 7Q248 17 236 8Q228 19 221 10Q208 19 194 8Q186 33 178 10Q170 19 163 8Q156 29 148 7Q138 17 127 8Q116 29 104 8Q96 25 87 8Q78 23 70 9Q62 33 53 7Q46 23 38 10Q24 27 11 10Q6 27 0 9Z";

/**
 * Festive trim for a product-card IMAGE container (the container must be
 * `position: relative`): snow cap, twinkling lights, Santa hat on the wishlist
 * heart and a candy-cane stripe along the bottom edge.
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
      {hat && <SantaHat className="ik-xmas-hat" />}
    </span>
  );
}

/** Small Santa hat to perch on a logo / avatar (parent must be position: relative). */
export function ChristmasLogoHat({ className = "" }: { className?: string }) {
  if (!CHRISTMAS_MODE) return null;
  return <SantaHat className={`ik-xmas-logo-hat ${className}`} />;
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
        <Ornament className="ik-xmas-wish-orn" /> Merry Christmas &amp; a Happy New Year from the IndieKonnect family{" "}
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
