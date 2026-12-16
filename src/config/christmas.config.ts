/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║  CHRISTMAS MASTER SWITCH                                         ║
 * ║                                                                  ║
 * ║  true  → full Christmas theme everywhere (snow, Santa, lights,   ║
 * ║          festive product cards, red/green palette, greetings…)   ║
 * ║  false → the app looks exactly like it did before Christmas.     ║
 * ║                                                                  ║
 * ║  Change the value below, then rebuild / restart the app.         ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */
export const CHRISTMAS_MODE: boolean = true;

/**
 * Fine-grained switches. They only matter while CHRISTMAS_MODE is true;
 * when the master switch is false every one of them is ignored.
 */
export const CHRISTMAS_FX = {
  /** Falling snow canvas over the whole app. */
  snow: true,
  /** Five-second festive welcome melody, once per document load. */
  welcomeAudio: true,
  /** Santa + reindeer sleigh flying across the sky every so often. */
  santaSleigh: true,
  /** Twinkling string lights hanging from the top of every page. */
  lights: true,
  /** Sparkle trail that follows the mouse (desktop only). */
  cursorSparkles: true,
  /** "Ho Ho Ho!" Santa greeting popup (once per browser session). */
  santaPopup: true,
  /** Snow cap + lights + Santa hat on every product card. */
  productCardTrim: true,
  /** Christmas ornament loader instead of the normal spinner. */
  loader: true,
  /** Confetti burst on order success. */
  confetti: true,
} as const;

/** Christmas Day (month is 1-based). Used by the countdown. */
export const CHRISTMAS_DATE = { month: 12, day: 25 } as const;

export type ChristmasFx = keyof typeof CHRISTMAS_FX;

/** True only when the master switch AND the given effect are on. */
export const fx = (name: ChristmasFx): boolean => CHRISTMAS_MODE && CHRISTMAS_FX[name];

/** Returns `className` while Christmas is on, otherwise an empty string. */
export const xmas = (className: string): string => (CHRISTMAS_MODE ? className : "");

/** Class added to every product-card root (empty when Christmas is off). */
export const XMAS_CARD: string = fx("productCardTrim") ? "ik-xmas-card" : "";
