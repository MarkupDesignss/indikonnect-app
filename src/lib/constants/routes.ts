// src/lib/constants/routes.ts
import { getCustomerDomain, getDistributorDomain } from "@/lib/appConfig";

export type AppPanel = "customer" | "distributor";

// ======================================================
// APPLICATION URL CONFIGURATION
// ======================================================

export const APP_URLS = {
  customer: getCustomerDomain(),
  distributor: getDistributorDomain(),
} as const;

// All routes are relative to the current domain root.
const withBasePath = (path: string): string => path;

// ======================================================
// APPLICATION ROUTES
// ======================================================

export const ROUTES = {
  // Authentication Routes
  auth: {
    customer: {
      login: withBasePath("/login"),
      verifyOTP: withBasePath("/verify-otp"),
      register: withBasePath("/register"),
    },

    distributor: {
      login: withBasePath("/distributor/login"),
      // Distributor OTP verification is an inline registration step.
      verifyOTP: withBasePath("/distributor/register"),
      register: withBasePath("/distributor/register"),
    },
  },

  // Customer Routes
  customer: {
    dashboard: withBasePath("/home"),
    profile: withBasePath("/profile"),
    orders: withBasePath("/orders"),
    wishlist: withBasePath("/wishlist"),
    cart: withBasePath("/cart"),
    checkout: withBasePath("/checkout"),
  },

  // Distributor Routes
  distributor: {
    dashboard: withBasePath("/distributor/dashboard"),
    profile: withBasePath("/distributor/profile"),
    network: withBasePath("/distributor/sponsor-tree"),
    commission: withBasePath("/distributor/commissions"),
    ledger: withBasePath("/distributor/transactions"),
    orders: withBasePath("/distributor/order-history"),
    team: withBasePath("/distributor/binary-tree"),
    products: withBasePath("/products"),
  },

  // Common Routes
  common: {
    home: withBasePath("/"),
    shop: withBasePath("/products"),
    collections: withBasePath("/products"),
    opportunity: withBasePath("/"),
    journal: withBasePath("/products"),
    contact: withBasePath("/contact"),
    support: withBasePath("/contact"),
    terms: withBasePath("/policies/terms-of-use"),
    privacy: withBasePath("/policies/privacy-policy"),
    faq: withBasePath("/policies/faqs"),
    about: withBasePath("/"),
  },
} as const;

// ======================================================
// TYPES
// ======================================================

export type RouteKey = keyof typeof ROUTES;

export type CustomerRoute = keyof typeof ROUTES.customer;

export type DistributorRoute = keyof typeof ROUTES.distributor;

export type RouteParams = Record<string, string | number>;

// ======================================================
// APPLICATION PANEL
// ======================================================

export const getCurrentAppPanel = (): AppPanel => {
  return process.env.NEXT_PUBLIC_APP_PANEL === "distributor"
    ? "distributor"
    : "customer";
};

// ======================================================
// ROUTE QUERY PARAMETERS
// ======================================================

export const getRoute = (route: string, params?: RouteParams): string => {
  if (!params || Object.keys(params).length === 0) {
    return route;
  }

  const hashIndex = route.indexOf("#");

  const baseRoute = hashIndex >= 0 ? route.slice(0, hashIndex) : route;

  const hash = hashIndex >= 0 ? route.slice(hashIndex) : "";

  const queryIndex = baseRoute.indexOf("?");

  const pathname = queryIndex >= 0 ? baseRoute.slice(0, queryIndex) : baseRoute;

  const existingQuery = queryIndex >= 0 ? baseRoute.slice(queryIndex + 1) : "";

  const searchParams = new URLSearchParams(existingQuery);

  Object.entries(params).forEach(([key, value]) => {
    searchParams.set(key, String(value));
  });

  const queryString = searchParams.toString();

  return `${pathname}${queryString ? `?${queryString}` : ""}${hash}`;
};

// ======================================================
// CROSS-DOMAIN URL HELPER
// ======================================================

export const getPanelUrl = (
  panel: AppPanel,
  route: string = "/",
  params?: RouteParams,
): string => {
  const baseUrl = APP_URLS[panel];

  if (!baseUrl) {
    throw new Error(`Missing application URL for panel: ${panel}`);
  }

  if (/^[a-z][a-z\d+.-]*:/i.test(route) || route.startsWith("//")) {
    throw new Error("Expected a relative application route");
  }

  const normalizedRoute = `/${route.replace(/^\/+/, "")}`;

  const url = new URL(getRoute(normalizedRoute, params), `${baseUrl}/`);

  if (url.origin !== new URL(baseUrl).origin) {
    throw new Error("Invalid application route");
  }

  return url.toString();
};

// ======================================================
// CUSTOMER AND DISTRIBUTOR URL HELPERS
// ======================================================

export const getCustomerUrl = (
  route: string = "/",
  params?: RouteParams,
): string => {
  return getPanelUrl("customer", route, params);
};

export const getDistributorUrl = (
  route: string = "/",
  params?: RouteParams,
): string => {
  return getPanelUrl("distributor", route, params);
};

// ======================================================
// AUTHENTICATION HELPERS
// ======================================================

// Relative login path for internal navigation and matching.
export const getLoginPath = (
  panel: AppPanel = getCurrentAppPanel(),
): string => {
  return ROUTES.auth[panel].login;
};

// Absolute login URL for cross-domain navigation.
export const getLoginUrl = (panel: AppPanel = getCurrentAppPanel()): string => {
  return getPanelUrl(panel, ROUTES.auth[panel].login);
};

export const getRegisterUrl = (
  panel: AppPanel = getCurrentAppPanel(),
): string => {
  return getPanelUrl(panel, ROUTES.auth[panel].register);
};

export const getVerifyOTPUrl = (
  panel: AppPanel = getCurrentAppPanel(),
): string => {
  return getPanelUrl(panel, ROUTES.auth[panel].verifyOTP);
};

// ======================================================
// ACTIVE ROUTE MATCHING
// ======================================================

const normalizePath = (pathname: string): string => {
  return (
    pathname
      .split(/[?#]/)[0]
      .replace(/\/{2,}/g, "/")
      .replace(/\/+$/, "") || "/"
  );
};

export const isActiveRoute = (pathname: string, route: string): boolean => {
  const current = normalizePath(pathname);
  const target = normalizePath(route);

  if (target === "/") {
    return current === "/";
  }

  return current === target || current.startsWith(`${target}/`);
};

// ======================================================
// BACKWARD-COMPATIBLE HELPERS
// ======================================================

// Preserve existing relative URL behavior.
export const getFullUrl = (route: string, params?: RouteParams): string => {
  return getRoute(route, params);
};

export const removeBasePath = (pathname: string): string => {
  return pathname || "/";
};

export const getBasePath = (): string => {
  return "";
};
