
// src/lib/redux/api/baseApi.ts

import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

import type {
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError,
} from "@reduxjs/toolkit/query";

import {
  getAppType,
  type AppType,
  getCustomerDomain,
  getDistributorDomain,
} from "@/lib/appConfig";

// =========================================================
// API BASE URL
// =========================================================

const PRODUCTION_API_BASE_URL =
  "https://indiekonnect.com/backend/api";

export const API_BASE_URL = (
  process.env.NODE_ENV === "production"
    ? PRODUCTION_API_BASE_URL
    : process.env.NEXT_PUBLIC_API_URL?.trim() ||
      PRODUCTION_API_BASE_URL
).replace(/\/+$/, "");

// =========================================================
// LOGIN REDIRECT URL
// =========================================================

const getRedirectUrl = (): string =>
  getAppType() === "distributor"
    ? `${getDistributorDomain()}/distributor/login/`
    : `${getCustomerDomain()}/login/`;

// =========================================================
// STORAGE KEY CONFIG
// =========================================================

type AppStorageConfig = {
  accessToken: string;
  refreshToken: string;
  userData: string;
  userType: string;
  loggedIn: string;
};

const APP_STORAGE: Record<AppType, AppStorageConfig> = {
  customer: {
    accessToken: "auth_token",
    refreshToken: "refresh_token",
    userData: "customer_user_data",
    userType: "customer_user_type",
    loggedIn: "customer_is_logged_in",
  },

  distributor: {
    accessToken: "distributor_token",
    refreshToken: "distributor_refresh_token",
    userData: "distributor_user_data",
    userType: "distributor_user_type",
    loggedIn: "distributor_is_logged_in",
  },
};

// =========================================================
// CLEAR CUSTOMER SESSION
// =========================================================

const clearCustomerSessionKeys = () => {
  if (typeof window === "undefined") return;

  const keys = [
    "customer_otp",
    "customer_phone",
    "verified_phone",
    "temp_token",
    "customer_otp_verification_data",
  ];

  keys.forEach((key) => localStorage.removeItem(key));
};

// =========================================================
// CLEAR DISTRIBUTOR SESSION
// =========================================================

const clearDistributorSessionKeys = () => {
  if (typeof window === "undefined") return;

  const keys = [
    "distributor_session",
    "distributor_email",
    "distributor_phone",
    "distributor_temp_token",
    "distributor_otp_verification_data",
  ];

  keys.forEach((key) => localStorage.removeItem(key));
};

// =========================================================
// LEGACY AUTH STATE SYNC
// =========================================================

const syncLegacyAuthState = () => {
  if (typeof window === "undefined") return;

  const customerToken = localStorage.getItem(
    APP_STORAGE.customer.accessToken,
  );

  const distributorToken = localStorage.getItem(
    APP_STORAGE.distributor.accessToken,
  );

  if (distributorToken) {
    const distributorUserData = localStorage.getItem(
      APP_STORAGE.distributor.userData,
    );

    localStorage.setItem("user_type", "distributor");
    localStorage.setItem("is_logged_in", "true");

    if (distributorUserData) {
      localStorage.setItem("user_data", distributorUserData);
    } else {
      localStorage.removeItem("user_data");
    }

    return;
  }

  if (customerToken) {
    const customerUserData = localStorage.getItem(
      APP_STORAGE.customer.userData,
    );

    localStorage.setItem("user_type", "customer");
    localStorage.setItem("is_logged_in", "true");

    if (customerUserData) {
      localStorage.setItem("user_data", customerUserData);
    } else {
      localStorage.removeItem("user_data");
    }

    return;
  }

  localStorage.removeItem("user_data");
  localStorage.removeItem("user_type");
  localStorage.removeItem("is_logged_in");
};

// =========================================================
// TOKEN MANAGER
// =========================================================

const TokenManager = {
  // GET ACCESS TOKEN
  getAccessToken: () => {
    if (typeof window === "undefined") return null;

    const appType = getAppType();

    return localStorage.getItem(
      APP_STORAGE[appType].accessToken,
    );
  },

  // GET REFRESH TOKEN
  getRefreshToken: () => {
    if (typeof window === "undefined") return null;

    const appType = getAppType();

    return localStorage.getItem(
      APP_STORAGE[appType].refreshToken,
    );
  },

  // SET TOKENS
  setTokens: (
    accessToken: string,
    refreshToken: string,
    explicitAppType?: AppType,
  ) => {
    if (typeof window === "undefined") return;

    const currentAppType = getAppType();

    // Prevent storing tokens in the wrong application.
    if (
      explicitAppType &&
      explicitAppType !== currentAppType
    ) {
      console.warn(
        "[Auth] Token app type mismatch:",
        {
          currentAppType,
          explicitAppType,
        },
      );

      return;
    }

    const appType = explicitAppType || currentAppType;
    const storage = APP_STORAGE[appType];

    // Save access token
    localStorage.setItem(
      storage.accessToken,
      accessToken,
    );

    // Save refresh token
    if (refreshToken) {
      localStorage.setItem(
        storage.refreshToken,
        refreshToken,
      );
    } else {
      localStorage.removeItem(storage.refreshToken);
    }

    // Save app-specific login state
    localStorage.setItem(storage.userType, appType);
    localStorage.setItem(storage.loggedIn, "true");

    // Maintain legacy login state
    localStorage.setItem("user_type", appType);
    localStorage.setItem("is_logged_in", "true");

    console.info(
      `[Auth] ${appType} token saved successfully`,
    );
  },

  // CLEAR TOKENS
  clearTokens: (explicitAppType?: AppType) => {
    if (typeof window === "undefined") return;

    const appType = explicitAppType || getAppType();
    const storage = APP_STORAGE[appType];

    localStorage.removeItem(storage.accessToken);
    localStorage.removeItem(storage.refreshToken);
    localStorage.removeItem(storage.userData);
    localStorage.removeItem(storage.userType);
    localStorage.removeItem(storage.loggedIn);

    if (appType === "customer") {
      clearCustomerSessionKeys();
    } else {
      clearDistributorSessionKeys();
    }

    syncLegacyAuthState();

    console.warn(
      `[Auth] ${appType} session cleared`,
    );
  },

  // GET USER DATA
  getUserData: () => {
    if (typeof window === "undefined") return null;

    const appType = getAppType();
    const storage = APP_STORAGE[appType];

    const userData = localStorage.getItem(
      storage.userData,
    );

    if (userData) {
      try {
        return JSON.parse(userData);
      } catch {
        return null;
      }
    }

    const legacyUserData = localStorage.getItem("user_data");

    if (!legacyUserData) return null;

    try {
      return JSON.parse(legacyUserData);
    } catch {
      return null;
    }
  },

  // SET USER DATA
  setUserData: (userData: unknown) => {
    if (typeof window === "undefined") return;

    const appType = getAppType();
    const storage = APP_STORAGE[appType];

    const serialized = JSON.stringify(userData);

    localStorage.setItem(
      storage.userData,
      serialized,
    );

    localStorage.setItem("user_data", serialized);
    localStorage.setItem("user_type", appType);
    localStorage.setItem("is_logged_in", "true");
  },

  // GET USER TYPE
  getUserType: () => {
    if (typeof window === "undefined") return null;

    const appType = getAppType();
    const accessToken = TokenManager.getAccessToken();

    if (!accessToken) return null;

    return appType;
  },

  // CHECK DISTRIBUTOR
  isDistributor: () => {
    if (typeof window === "undefined") return false;

    return (
      getAppType() === "distributor" &&
      Boolean(
        localStorage.getItem(
          APP_STORAGE.distributor.accessToken,
        ),
      )
    );
  },

  // CHECK CUSTOMER
  isCustomer: () => {
    if (typeof window === "undefined") return false;

    return (
      getAppType() === "customer" &&
      Boolean(
        localStorage.getItem(
          APP_STORAGE.customer.accessToken,
        ),
      )
    );
  },
};

// =========================================================
// CHECK AUTHENTICATION REQUEST
// =========================================================

const isAuthRequest = (
  args: string | FetchArgs,
): boolean => {
  const requestUrl =
    typeof args === "string" ? args : args.url;

  let pathname = "";

  try {
    pathname = new URL(
      requestUrl,
      `${API_BASE_URL}/`,
    ).pathname;
  } catch {
    pathname = requestUrl.split("?")[0].split("#")[0];
  }

  pathname = pathname
    .replace(/\/+$/, "")
    .toLowerCase();

  // These APIs should never trigger automatic logout.
  const authEndpointPattern =
    /\/(login|logout|register|registration|verify-otp|otp-verification|send-otp|resend-otp|verify-phone|forgot-password|reset-password|check-otp)(?:\/|$)/i;

  return authEndpointPattern.test(pathname);
};

// =========================================================
// AUTH HEADERS
// =========================================================

const baseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,

  prepareHeaders: (headers) => {
    const token = TokenManager.getAccessToken();

    if (token) {
      headers.set(
        "Authorization",
        `Bearer ${token}`,
      );
    }

    headers.set("Accept", "application/json");

    return headers;
  },
});

// =========================================================
// AUTH SESSION FAILURE / 401 REDIRECT
// =========================================================

const redirectAuthenticatedUserToLanding = () => {
  if (typeof window === "undefined") return;

  const appType = getAppType();

  const redirectUrl = getRedirectUrl();

  // Check current path
  const currentPath =
    window.location.pathname.replace(/\/+$/, "") || "/";

  const targetPath = new URL(
    redirectUrl,
    window.location.origin,
  ).pathname.replace(/\/+$/, "");

  // Clear only current application session
  TokenManager.clearTokens(appType);

  // Prevent redirect loop on login page
  if (currentPath === targetPath) {
    return;
  }

  // Redirect to correct login page
  window.location.replace(redirectUrl);
};

// =========================================================
// BASE QUERY WITH 401 HANDLING
// =========================================================

const baseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  // Capture app and token before request.
  const appTypeAtRequest = getAppType();

  const tokenAtRequest =
    TokenManager.getAccessToken();

  // Execute API request
  const result = await baseQuery(
    args,
    api,
    extraOptions,
  );

  // =======================================================
  // HANDLE 401 ONLY FOR AUTHENTICATED REQUESTS
  // =======================================================

  if (
    result.error?.status === 401 &&
    !api.signal.aborted
  ) {
    // 1. Never logout for login/OTP/password APIs.
    if (isAuthRequest(args)) {
      return result;
    }
    // Registration uses its own contact-proof token. A rejected draft request
    // should be handled by the registration screen, not log out the portal.
    if (typeof args !== "string" && new Headers(args.headers as HeadersInit | undefined).has("X-Registration-Token")) {
      const path = args.url.split("?")[0].replace(/\/+$/, "");
      if (/\/distributor\/(?:step-data\/|step[1-7]-|verify-sponsor$|verify-placement$|kyc\/digilocker\/)/i.test(path)) return result;
    }

    // 2. If request started without a token,
    //    do not clear the current session.
    if (!tokenAtRequest) {
      return result;
    }

    // 3. Do not clear another application's session.
    if (getAppType() !== appTypeAtRequest) {
      return result;
    }

    // 4. If token changed while the request was running,
    //    this response belongs to the previous token.
    if (
      TokenManager.getAccessToken() !== tokenAtRequest
    ) {
      return result;
    }

    // 5. Only clear the session if the same
    //    authenticated token received a 401.
    redirectAuthenticatedUserToLanding();
  }

  return result;
};

// =========================================================
// BASE API
// =========================================================

export const baseApi = createApi({
  reducerPath: "api",

  baseQuery: baseQueryWithReauth,

  tagTypes: [
    // GLOBAL / LEGACY
    "Auth",
    "Registration",
    "Distributor",
    "Customer",
    "User",
    "UserProfile",
    "Order",
    "Orders",
    "OrderStatus",
    "Wishlist",
    "Product",
    "Products",
    "Addresses",
    "Cart",
    "Contact",
    "Subscriber",
    "Category",
    "Header",
    "ShippingMethods",
    "Dashboard",
    "Brand",
    "Testimonial",
    "FAQ",
    "UserDashboard",
    "AvailablePlacements",
    "MyAccounts",
    "TCBankDashboard",

    // DISTRIBUTOR AUTH / KYC FLOW
    "DistributorCheckStatus",
    "DistributorCheckDistributor",
    "DistributorStepData",
    "DistributorPersonal",
    "DistributorSponsor",
    "DistributorAadhaar",
    "DistributorPAN",
    "DistributorBank",
    "DistributorLocation",
    "DistributorSubmit",
    "ForgotPassword",
    "ResetPassword",
    "DistributorPendingPlacements",
    "Beneficiaries",

    // CORRECTION / ADMIN REQUESTS
    "Correction",

    // OPTIONAL
    "Notifications",
    "KYCStatus",
    "PaymentGatewaySettings",
  ],

  endpoints: () => ({}),
});

// =========================================================
// EXPORTS
// =========================================================

export {
  TokenManager,
  getRedirectUrl,
};

export default baseApi;
