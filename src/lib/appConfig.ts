// Build-time panel configuration: identical during static rendering and hydration.
export type AppType = "customer" | "distributor";

export const CUSTOMER_BASE_PATH = "";
export const DISTRIBUTOR_BASE_PATH = "";

const panel = process.env.NEXT_PUBLIC_APP_PANEL;
const isDevelopment = process.env.NODE_ENV === "development";

export const getAppType = (): AppType =>
  panel === "distributor" ? "distributor" : "customer";

export const getAppBasePath = (): string => "";
export const getAppHomeUrl = (): string => "/";

export const getCustomerDomain = (): string =>
  (process.env.NEXT_PUBLIC_CUSTOMER_APP_URL ||
    (isDevelopment ? "http://localhost:3000" : "https://indiekonnect.com")).replace(/\/+$/, "");

export const getDistributorDomain = (): string =>
  (process.env.NEXT_PUBLIC_DISTRIBUTOR_APP_URL ||
    (isDevelopment ? "http://localhost:3001" : "https://distributor.indiekonnect.com")).replace(/\/+$/, "");

export const isCustomerApp = (): boolean => getAppType() === "customer";
export const isDistributorApp = (): boolean => getAppType() === "distributor";
