/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║  HAPPY NEW YEAR MASTER SWITCH                                    ║
 * ║                                                                  ║
 * ║  true  → premium New Year 2027 theme on every page               ║
 * ║  false → the original IndieKonnect look, nothing seasonal        ║
 * ║                                                                  ║
 * ║  Change the value below, then rebuild / restart the app.         ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */
export const HAPPY_NEW_YEAR: boolean = true;

/** Individual effects. They only matter while HAPPY_NEW_YEAR is true. */
export const NEW_YEAR_FX = {
  /** Crackers: full show on home, only at the sides elsewhere, none on checkout/payment. */
  fireworks: true,
  /** Sky shots: rockets that climb from the bottom and burst. */
  skyshots: true,
  /** New Year card after successful API actions. */
  apiGreetings: true,
  /** Sparkle trail behind the mouse (desktop only). */
  cursorSparkles: true,
  /** Twinkling lights along the top edge. */
  lights: true,
  /** Full-screen welcome scene (~22 s), once per browser session. */
  intro: true,
  /** Upbeat New Year party music played by the welcome scene. */
  tune: true,
  /** Full-screen celebration when the clock strikes midnight. */
  midnightCelebration: true,
  /** Page-wise greeting strip under the header. */
  ribbon: true,
  /** New Year finish on product cards. */
  productCardTrim: true,
  /** Balloons flying up the sides of pages and greeting banners. */
  balloons: true,
  /** Gold "2027" loader instead of the normal loader. */
  loader: true,
  /** Celebration burst on order confirmation. */
  confetti: true,
  /** "Happy New Year" line under success messages (toasts). */
  toastWish: true,
} as const;

export type NewYearFx = keyof typeof NEW_YEAR_FX;

/** True only when the master switch AND the given effect are on. */
export const fx = (name: NewYearFx): boolean => HAPPY_NEW_YEAR && NEW_YEAR_FX[name];

/** The year being welcomed. The countdown targets 1 January, visitor's local time. */
export const NEW_YEAR = 2027;

/* ──────────────────────────────────────────────────────────────────
   ALL NEW YEAR WORDING LIVES HERE. Edit text only in this block.
   ────────────────────────────────────────────────────────────────── */
export const NY_TEXT = {
  siteTitle: `IndieKonnect · Happy New Year ${NEW_YEAR}`,
  greeting: `Happy New Year ${NEW_YEAR}`,
  cardTag: `✦ HAPPY ${NEW_YEAR}`,
  toastWish: `✨ Happy New Year ${NEW_YEAR}`,
  toastRetry: "New year, fresh start. Please try once more.",
  loader: `Stepping into ${NEW_YEAR}…`,
  blessing: "May joy blossom for you in every season of the year.",
  from: "With love, from IndieKonnect",

  /** Line shown on the card after each successful action, by API endpoint name. */
  actions: {
    addToCart: "Added to your New Year cart. Happy shopping!",
    moveToCart: "Moved to your New Year cart.",
    moveAllToCart: "Your wishes are now in your New Year cart.",
    addToWishlist: "Saved to your New Year wishlist.",
    removeFromWishlist: "Wishlist refreshed for the new year.",
    removeFromCart: "Your cart is updated.",
    updateCartItem: "Your cart is updated.",
    placeOrder: "Thank you for your first joys of the new year. Your order is placed!",
    addRatingReview: "Thank you for your New Year feedback.",
    subscribe: "You're in! New Year offers are on their way.",
    submitContact: "Message received. We'll be in touch soon.",
    createAddress: "Address saved for your New Year deliveries.",
    updateAddress: "Address updated.",
    updateUserProfile: "Fresh year, fresh profile. Saved!",
    changePassword: "A fresh password for a fresh year.",
    sendOTP: "Your OTP is on its way.",
    distributorsendOTP: "Your OTP is on its way.",
    verifyOTP: "Verified. Welcome to the new year!",
    distributorLogin: "Welcome back. A year of growth awaits!",
    confirmRegistration: "Welcome to the IndieKonnect family!",
    redeemCoins: "Coins redeemed. Enjoy your New Year treat!",
  } as Record<string, string>,
  defaultAction: "Done! Wishing you a wonderful year ahead.",
  silentActions: ["refreshToken", "logout", "checkProductStock", "checkCartStock", "expandDistributorGenealogyTree", "checkAccount", "distributorCheckStatus", "checkDistributor", "mergeCart", "updateCVAllocation", "applyCoins", "setDistributorPlacement"],

  announcement: [
    `Happy New Year ${NEW_YEAR}`,
    "New beginnings, new opportunities",
    "One Nation. One Network. Endless Possibilities.",
    `Make ${NEW_YEAR} your year of growth`,
  ],

  /** The lines that write themselves in the welcome scene. */
  wishes: [
    { small: "May This", big: "New Year" },
    { small: "Bless You With", big: "Love & Happiness" },
    { small: "We Wish You", big: "Happy New Year" },
    { small: "To You And", big: "Your Family" },
  ],

  intro: {
    label: "New Year greeting",
    skip: "Enter IndieKonnect",
    replay: "♪ Watch the celebration",
  },

  homeLine: "New beginnings, happy shopping.",

  midnight: {
    title: `Happy New Year ${NEW_YEAR}!`,
    body: "Wishing you health, happiness and success all year long.",
    button: "Let's begin",
  },

  footer: {
    title: `Happy New Year ${NEW_YEAR}`,
    body: "Wishing every member of the IndieKonnect family a prosperous and joyful year ahead.",
  },

  dashboard: {
    hello: `Happy New Year ${NEW_YEAR}`,
    body: "A fresh year, a fresh leaderboard. Set your goals and grow your network with confidence.",
  },

  /** Page-wise greeting. The longest matching path wins. */
  pages: {
    "/products": "New year, new favourites. Discover collections to begin with.",
    "/product": "Start the year with something you love.",
    "/cart": "Your first picks of the new year are waiting.",
    "/checkout": "One last step to your New Year order.",
    "/order-confirmation": "Thank you! What a lovely way to welcome the new year.",
    "/payment-result": "Thank you for shopping with us into the new year.",
    "/orders": "Track your New Year deliveries here.",
    "/wishlist": "Turn this year's wishes into next year's joys.",
    "/profile": "A fresh year is a good time to refresh your details.",
    "/contact": "We're here to help you start the year right.",
    "/promotion": "Ring in the year with something special.",
    "/policies": "Starting the year with clarity and trust.",
    "/footer-policy": "Starting the year with clarity and trust.",
    "/auth": "Begin your new year with IndieKonnect.",
    "/login": "Welcome back, and welcome to a new year.",
    "/register": "New year, new journey. Join IndieKonnect.",
    "/verify-otp": "Just one step into your new year.",
    "/distributor": "New year, new ranks. Here's to your growth.",
    "/distributor/dashboard": "Your year of growth starts here.",
    "/distributor/wallet": "Here's to a rewarding year ahead.",
    "/distributor/commissions": "May your earnings grow all year.",
    "/distributor/weekly-commission": "May your earnings grow all year.",
    "/distributor/profile/weekly-commission": "May your earnings grow all year.",
    "/distributor/transactions": "Every transaction, a step forward this year.",
    "/distributor/order-history": "Your orders, ready for a new year.",
    "/distributor/binary-tree": "Grow your tree, grow together.",
    "/distributor/sponsor-tree": "Grow your tree, grow together.",
    "/distributor/profile/binary-tree": "Grow your tree, grow together.",
    "/distributor/my-referral": "Invite someone to start the year with you.",
    "/distributor/referrals": "Invite someone to start the year with you.",
    "/distributor/sales-calendar": "Plan your best year, week by week.",
    "/distributor/kyc": "Begin the year fully verified.",
    "/distributor/login": "Welcome back, partner. A new year of growth awaits.",
    "/distributor/register": "Start your business journey with the new year.",
  } as Record<string, string>,

  defaultPageWish: "Wishing you a bright and prosperous year ahead.",
} as const;

/** Greeting for the current route. */
export function pageWish(pathname: string | null): string {
  const path = (pathname || "/").replace(/\/+$/, "") || "/";
  const key = Object.keys(NY_TEXT.pages)
    .filter((k) => path === k || path.startsWith(`${k}/`))
    .sort((a, b) => b.length - a.length)[0];
  return key ? NY_TEXT.pages[key] : NY_TEXT.defaultPageWish;
}

/** Returns `className` while the theme is on, otherwise an empty string. */
export const ny = (className: string): string => (HAPPY_NEW_YEAR ? className : "");

/** Class added to every product-card root (empty when the theme is off). */
export const NY_CARD: string = fx("productCardTrim") ? "ik-ny-card" : "";
