import { HAPPY_NEW_YEAR, NEW_YEAR, NY_TEXT, fx } from "@/config/newyear.config";
import NewYearScene from "./NewYearScene";
import BannerSky from "./BannerSky";
import { Bulbs } from "./NewYearParty";
import { FLORAL_BOTTOM } from "./florals";
import { Backdrop, GoldYear, Lettering, Sparkle, Star } from "./NewYearArt";

/** Mounted once in the root layout: lights, crackers, sky shots, welcome scene. */
export function NewYearDecor() {
  if (!HAPPY_NEW_YEAR) return null;
  return <NewYearScene />;
}

export function NewYearGreeting({ compact = false }: { compact?: boolean }) {
  if (!HAPPY_NEW_YEAR) return null;
  return (
    <div className={compact ? "ik-ny-greeting ik-ny-greeting--compact" : "ik-ny-greeting"}>
      <Sparkle />
      <span>{NY_TEXT.greeting}</span>
      <Sparkle />
    </div>
  );
}

/** New Year finish for a product-card image (the container must be `position: relative`). */
export function NewYearCardTrim({ tag = true }: { tag?: boolean }) {
  if (!fx("productCardTrim")) return null;
  return (
    <span className="ik-ny-trim" aria-hidden="true">
      {tag && <span className="ik-ny-tag">{NY_TEXT.cardTag}</span>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {tag && <img className="ik-ny-trim-flora" src={FLORAL_BOTTOM} alt="" />}
    </span>
  );
}

/** One quiet line under the home header, instead of a banner. */
export function NewYearHomeLine() {
  if (!HAPPY_NEW_YEAR) return null;
  return (
    <p className="ik-ny-homeline">
      <Bulbs count={30} className="ik-ny-bulbs--strip" />
      <GoldYear />
      <strong>Happy New Year</strong>
      <span>{NY_TEXT.homeLine}</span>
    </p>
  );
}

/** Balloon "27" badge worn by a logo (parent must be position: relative). */
export function NewYearLogoSpark({ className = "" }: { className?: string }) {
  if (!HAPPY_NEW_YEAR) return null;
  return (
    <span className={`ik-ny-logo-badge ${className}`} aria-hidden="true">
      <GoldYear text={String(NEW_YEAR).slice(2)} className="ik-ny-logo-year" />
      <Sparkle />
    </span>
  );
}

/** Greeting poster above the page footers. */
export function NewYearFooterScene() {
  if (!HAPPY_NEW_YEAR) return null;
  return (
    <div className="ik-ny-footer ik-ny-night" role="note">
      <Backdrop />
      <BannerSky rate={0.22} />
      <Lettering />
    </div>
  );
}

/** Greeting card for the distributor dashboard. */
export function NewYearWelcome({ name }: { name?: string }) {
  if (!HAPPY_NEW_YEAR) return null;
  return (
    <div className="ik-ny-welcome" role="note">
      <Star />
      <div>
        <strong>
          {NY_TEXT.dashboard.hello}
          {name ? `, ${name}` : ""}!
        </strong>
        <span>{NY_TEXT.dashboard.body}</span>
      </div>
      <b aria-hidden="true">{NEW_YEAR}</b>
    </div>
  );
}

/** Flower card background with balloons, bulbs and rockets for the landing banner. */
export function NewYearHeroFx() {
  if (!HAPPY_NEW_YEAR) return null;
  return (
    <div className="ik-ny-herofx ik-ny-night" aria-hidden="true">
      <Backdrop />
      <BannerSky rate={0.25} power={0.9} />
    </div>
  );
}

/** The wish on the landing banner, on one line. */
export function NewYearHeroWish() {
  if (!HAPPY_NEW_YEAR) return null;
  return (
    <p className="ik-ny-herowish">
      Happy New Year <b>{NEW_YEAR}</b>
    </p>
  );
}
