import Link from "next/link";
import { CHRISTMAS_MODE } from "@/config/christmas.config";
import ChristmasCountdown from "./ChristmasCountdown";
import { GiftBox, Ornament, SantaClaus, SantaSleigh, Snowman, XmasTree } from "./ChristmasArt";

const STARS = [
  [6, 14, 2], [14, 38, 1.4], [22, 10, 1.8], [31, 30, 1.2], [41, 12, 2.2], [48, 42, 1.4], [56, 8, 1.6],
  [63, 30, 2], [71, 14, 1.4], [79, 36, 1.8], [87, 10, 2.2], [93, 28, 1.4], [11, 58, 1.2], [36, 52, 1.6], [68, 54, 1.2], [84, 60, 1.6],
];

/** Night-sky Christmas hero: moon, stars, Santa's sleigh, tree, snowman, countdown. Pure server markup + one tiny client timer. */
export default function ChristmasBanner() {
  if (!CHRISTMAS_MODE) return null;
  return (
    <section className="ik-xmas-hero" aria-label="Christmas greetings from IndieKonnect">
      <div className="ik-xmas-hero-sky" aria-hidden="true">
        {STARS.map(([x, y, s], i) => (
          <span key={i} className="ik-xmas-star" style={{ left: `${x}%`, top: `${y}%`, width: s * 2, height: s * 2, animationDelay: `${(i % 6) * 0.45}s` }} />
        ))}
        <span className="ik-xmas-moon" />
        <div className="ik-xmas-hero-sleigh"><SantaSleigh /></div>
      </div>

      <div className="ik-xmas-hero-inner">
        <div className="ik-xmas-hero-copy">
          <span className="ik-christmas-kicker">🎄 THE SEASON OF GIVING</span>
          <h2>
            Ho Ho Ho!
            <em>Merry Christmas</em>
          </h2>
          <p>Unwrap festive finds, meaningful gifts and the little joys that bring everyone together this Christmas.</p>
          <ChristmasCountdown />
          <div className="ik-xmas-hero-cta">
            <Link href="/products" className="ik-xmas-btn ik-xmas-btn--red">🎁 Shop Christmas Gifts</Link>
            <span className="ik-christmas-banner-signature">With love, IndieKonnect</span>
          </div>
        </div>

        <div className="ik-xmas-hero-art" aria-hidden="true">
          <Ornament className="ik-xmas-hang ik-xmas-hang--a" />
          <Ornament className="ik-xmas-hang ik-xmas-hang--b" />
          <XmasTree className="ik-xmas-art-tree" />
          <SantaClaus className="ik-xmas-art-santa" />
          <Snowman className="ik-xmas-art-snowman" />
          <GiftBox className="ik-xmas-art-gift ik-xmas-art-gift--a" />
          <GiftBox className="ik-xmas-art-gift ik-xmas-art-gift--b" />
        </div>
      </div>

      <svg className="ik-xmas-hero-hills" viewBox="0 0 1200 70" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="M0 70V34Q160 8 330 30T660 24T960 32T1200 16V70Z" fill="#cfe0f3" />
        <path d="M0 70V46Q200 22 400 42T800 38T1200 34V70Z" fill="#ffffff" />
      </svg>
    </section>
  );
}
