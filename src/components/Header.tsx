"use client";

import { useHydrated } from "@/lib/hooks/useHydrated";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { HiOutlineMenuAlt3, HiOutlineX } from "react-icons/hi";
import {
  FiArrowRight,
  FiUser,
  FiUsers,
  FiChevronDown,
} from "react-icons/fi";

import { getFont, FONT_WEIGHT } from "@/lib/constants/font-family";
import { ROUTES } from "@/lib/constants/routes";
import Logo from "../../public/indiekonnect-web/images/logo.png";

import {
  getCustomerDomain,
  getDistributorDomain,
} from "@/lib/appConfig";

type AccountType = "customer" | "distributor";

interface HeaderAccount {
  type: AccountType;
  name: string;
  image: string | null;
}

interface AuthTokenSnapshot {
  customer: string | null;
  distributor: string | null;
}

/* =========================================================
   SHARED ACCOUNT COOKIE

   - localhost: shared automatically between port 3000 and 3001
   - production: shared between indiekonnect.com and
     distributor.indiekonnect.com using Domain=.indiekonnect.com
   - This cookie stores account TYPE + display NAME, never auth tokens.
========================================================= */

const ACTIVE_ACCOUNT_COOKIE = "ik_active_account";
const ACTIVE_ACCOUNT_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

interface SharedAccountCookie {
  type: AccountType;
  name: string | null;
}

const getSharedCookieDomain = () => {
  if (typeof window === "undefined") return "";

  const hostname = window.location.hostname.toLowerCase();
  const isIndieKonnectDomain =
    hostname === "indiekonnect.com" ||
    hostname.endsWith(".indiekonnect.com");

  return isIndieKonnectDomain ? "; Domain=.indiekonnect.com" : "";
};

const getCookieSecureAttribute = () =>
  typeof window !== "undefined" && window.location.protocol === "https:"
    ? "; Secure"
    : "";

/**
 * The shared cookie contains only the active account type and display name.
 * It never contains an authentication token and is used only for header UI.
 */
const getSharedAccountCookie = (): SharedAccountCookie | null => {
  if (typeof document === "undefined") return null;

  try {
    const cookie = document.cookie
      .split(";")
      .map((item) => item.trim())
      .find((item) => item.startsWith(`${ACTIVE_ACCOUNT_COOKIE}=`));

    const rawValue = cookie?.slice(ACTIVE_ACCOUNT_COOKIE.length + 1);
    if (!rawValue) return null;

    let decodedValue = rawValue;
    try {
      decodedValue = decodeURIComponent(rawValue);
    } catch {
      // Read older, non-encoded cookie values below.
    }

    // Backward compatibility with the earlier cookie format:
    // ik_active_account=customer or ik_active_account=distributor
    if (decodedValue === "customer" || decodedValue === "distributor") {
      return { type: decodedValue, name: null };
    }

    try {
      const parsed = JSON.parse(decodedValue);
      if (parsed?.type === "customer" || parsed?.type === "distributor") {
        return {
          type: parsed.type,
          name:
            typeof parsed.name === "string" && parsed.name.trim()
              ? parsed.name.trim()
              : null,
        };
      }
    } catch {
      // Invalid or expired-format cookie; treat as no shared account.
    }

    return null;
  } catch (error) {
    console.error("Unable to read shared account cookie:", error);
    return null;
  }
};

const getActiveAccountCookie = (): AccountType | null =>
  getSharedAccountCookie()?.type || null;

const setActiveAccountCookie = (type: AccountType, name?: string | null) => {
  if (typeof document === "undefined") return;

  try {
    const current = getSharedAccountCookie();
    const displayName =
      typeof name === "string" && name.trim()
        ? name.trim()
        : current?.type === type
          ? current.name
          : null;

    const value = encodeURIComponent(
      JSON.stringify({ type, name: displayName })
    );

    document.cookie =
      `${ACTIVE_ACCOUNT_COOKIE}=${value}; Path=/; Max-Age=${ACTIVE_ACCOUNT_COOKIE_MAX_AGE}; SameSite=Lax` +
      getSharedCookieDomain() +
      getCookieSecureAttribute();
  } catch (error) {
    console.error("Unable to set shared account cookie:", error);
  }
};

const clearActiveAccountCookie = () => {
  if (typeof document === "undefined") return;

  try {
    document.cookie =
      `${ACTIVE_ACCOUNT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax` +
      getSharedCookieDomain() +
      getCookieSecureAttribute();
  } catch (error) {
    console.error("Unable to clear shared account cookie:", error);
  }
};

const readAuthTokenSnapshot = (): AuthTokenSnapshot => {
  if (typeof window === "undefined") {
    return { customer: null, distributor: null };
  }

  try {
    return {
      customer: localStorage.getItem("auth_token")?.trim() || null,
      distributor: localStorage.getItem("distributor_token")?.trim() || null,
    };
  } catch (error) {
    console.error("Unable to read login tokens:", error);
    return { customer: null, distributor: null };
  }
};

/* =========================================================
   ACCOUNT DATA HELPERS
========================================================= */

const getAccountFromStorage = (): HeaderAccount | null => {
  if (typeof window === "undefined") return null;

  try {
    const tokens = readAuthTokenSnapshot();
    const sharedAccount = getSharedAccountCookie();
    const type: AccountType | null =
      sharedAccount?.type ||
      (tokens.distributor ? "distributor" : tokens.customer ? "customer" : null);

    if (!type) return null;

    // Never read the other account's profile from this app's localStorage.
    // The opposite subdomain has a separate localStorage by browser design.
    const hasMatchingLocalToken =
      type === "distributor" ? Boolean(tokens.distributor) : Boolean(tokens.customer);

    const storageKeys =
      type === "distributor"
        ? ["distributor_user_data", "distributor_profile"]
        : ["customer_user_data", "user_data"];

    const rawData = hasMatchingLocalToken
      ? storageKeys.map((key) => localStorage.getItem(key)).find(Boolean) || null
      : null;

    let parsedData: any = {};

    if (rawData) {
      try {
        parsedData = JSON.parse(rawData);
      } catch (error) {
        console.error("Unable to parse account data:", error);
      }
    }

    const candidates = [
      parsedData?.data?.user,
      parsedData?.user,
      parsedData?.data?.profile,
      parsedData?.profile,
      parsedData?.data,
      parsedData,
    ].filter(
      (item) =>
        item &&
        typeof item === "object" &&
        !Array.isArray(item)
    );

    const getString = (keys: string[]): string | null => {
      for (const candidate of candidates) {
        for (const key of keys) {
          const value = candidate?.[key];

          if (typeof value === "string" && value.trim()) {
            return value.trim();
          }
        }
      }

      return null;
    };

    const firstName =
      getString(["first_name", "firstName", "firstname"]) || "";

    const lastName =
      getString(["last_name", "lastName", "lastname"]) || "";

    const name =
      getString([
        "full_name",
        "fullname",
        "name",
        "display_name",
        "username",
        "customer_name",
        "distributor_name",
      ]) ||
      `${firstName} ${lastName}`.trim() ||
      sharedAccount?.name ||
      (type === "distributor" ? "Distributor" : "Customer");

    let image =
      getString([
        "profile_image",
        "profileImage",
        "profile_image_url",
        "profile_picture",
        "avatar",
        "avatar_url",
        "image",
        "image_url",
        "picture",
        "photo",
        "photo_url",
        "profile_pic",
      ]);

    // Handle profile image returned as an object.
    if (!image) {
      for (const candidate of candidates) {
        const profileImage =
          candidate?.profile_image ||
          candidate?.profileImage ||
          candidate?.profile_picture;

        if (profileImage && typeof profileImage === "object") {
          image =
            profileImage?.url ||
            profileImage?.path ||
            profileImage?.image ||
            profileImage?.original_url ||
            null;

          if (image) break;
        }
      }
    }

    // Normalize relative image paths.
    if (
      image &&
      !image.startsWith("http://") &&
      !image.startsWith("https://") &&
      !image.startsWith("data:") &&
      !image.startsWith("blob:") &&
      !image.startsWith("/")
    ) {
      image = `/${image}`;
    }

    return {
      type,
      name,
      image: image || null,
    };
  } catch (error) {
    console.error("Account data error:", error);
    return null;
  }
};

/* =========================================================
   PROFILE INITIALS
========================================================= */

const getInitials = (name: string) => {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join("")
      .toUpperCase() || "U"
  );
};

/* =========================================================
   HEADER COMPONENT
========================================================= */

export default function Header() {
  const mounted = useHydrated();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const [account, setAccount] = useState<HeaderAccount | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const tokenSnapshotRef = useRef<AuthTokenSnapshot | null>(null);

  /* =========================================================
     LOAD + SYNCHRONIZE ACCOUNT DATA

     Header watches this app's localStorage for a newly-created or
     removed login token, then updates the shared cookie. It also
     checks the cookie periodically because cookie changes made by
     the other subdomain do not emit a storage event.
  ========================================================= */

  useEffect(() => {
    const syncAccount = () => {
      const currentTokens = readAuthTokenSnapshot();
      const previousTokens = tokenSnapshotRef.current;
      const currentSharedAccount = getSharedAccountCookie();

      if (!previousTokens) {
        // On first load, use this origin's existing session only when no
        // shared account has already been selected on the other subdomain.
        if (!currentSharedAccount) {
          const initialAccount = currentTokens.distributor
            ? "distributor"
            : currentTokens.customer
              ? "customer"
              : null;

          if (initialAccount) setActiveAccountCookie(initialAccount);
        }
      } else {
        // Detect login/logout changes made by this app. The other app's
        // localStorage is intentionally never accessed.
        if (
          currentTokens.distributor &&
          previousTokens.distributor !== currentTokens.distributor
        ) {
          setActiveAccountCookie("distributor");
        } else if (
          currentTokens.customer &&
          previousTokens.customer !== currentTokens.customer
        ) {
          setActiveAccountCookie("customer");
        } else if (
          previousTokens.distributor &&
          !currentTokens.distributor &&
          getActiveAccountCookie() === "distributor"
        ) {
          if (currentTokens.customer) {
            setActiveAccountCookie("customer");
          } else {
            clearActiveAccountCookie();
          }
        } else if (
          previousTokens.customer &&
          !currentTokens.customer &&
          getActiveAccountCookie() === "customer"
        ) {
          if (currentTokens.distributor) {
            setActiveAccountCookie("distributor");
          } else {
            clearActiveAccountCookie();
          }
        }
      }

      // If the shared cookie was cleared but this origin still has a valid
      // session, restore the active account from this app's own token.
      if (!getActiveAccountCookie()) {
        const remainingAccount = currentTokens.distributor
          ? "distributor"
          : currentTokens.customer
            ? "customer"
            : null;

        if (remainingAccount) setActiveAccountCookie(remainingAccount);
      }

      tokenSnapshotRef.current = currentTokens;
      const nextAccount = getAccountFromStorage();

      // This origin can read its own profile, so publish the display name
      // for the other subdomain's header. Do not overwrite the cookie with
      // generic fallback names when the matching token is not local.
      if (nextAccount) {
        const hasMatchingLocalToken =
          nextAccount.type === "distributor"
            ? Boolean(currentTokens.distributor)
            : Boolean(currentTokens.customer);

        if (hasMatchingLocalToken) {
          const shared = getSharedAccountCookie();
          if (shared?.type !== nextAccount.type || shared?.name !== nextAccount.name) {
            setActiveAccountCookie(nextAccount.type, nextAccount.name);
          }
        }
      }

      setAccount((previousAccount) => {
        if (
          previousAccount?.type === nextAccount?.type &&
          previousAccount?.name === nextAccount?.name &&
          previousAccount?.image === nextAccount?.image
        ) {
          return previousAccount;
        }

        return nextAccount;
      });
    };

    syncAccount();

    // Cookie changes on another subdomain do not dispatch a storage event.
    const intervalId = window.setInterval(syncAccount, 500);

    window.addEventListener("storage", syncAccount);
    window.addEventListener("focus", syncAccount);
    window.addEventListener("pageshow", syncAccount);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("storage", syncAccount);
      window.removeEventListener("focus", syncAccount);
      window.removeEventListener("pageshow", syncAccount);
    };
  }, []);

  /* =========================================================
     CUSTOMER LOGIN / HOME
  ========================================================= */

  const goToCustomer = () => {
    // This option is shown only when Customer is NOT the active account.
    // Always open the Customer login/signup route for account switching.
    const customerDomain = getCustomerDomain().replace(/\/+$/, "");
    window.location.assign(
      `${customerDomain}${ROUTES.auth.customer.login}`
    );
  };

  /* =========================================================
     DISTRIBUTOR LOGIN / HOME
  ========================================================= */

  const goToDistributor = () => {
    // This option is shown only when Distributor is NOT the active account.
    // Always open the Distributor login/signup route for account switching.
    const distributorDomain = getDistributorDomain().replace(/\/+$/, "");
    window.location.assign(
      `${distributorDomain}${ROUTES.auth.distributor.login}`
    );
  };

  /* =========================================================
     PROFILE CLICK
  ========================================================= */

  const handleProfileClick = () => {
    if (!account) return;

    if (account.type === "customer") {
      const customerDomain = getCustomerDomain().replace(/\/+$/, "");
      window.location.assign(`${customerDomain}/home/`);
    } else {
      const distributorDomain = getDistributorDomain().replace(/\/+$/, "");
      window.location.assign(`${distributorDomain}/home/`);
    }
  };

  /* =========================================================
     JOIN OPTION HANDLER
  ========================================================= */

  const handleJoinOption = (type: AccountType) => {
    setIsDropdownOpen(false);
    setMobileOpen(false);

    if (type === "customer") {
      goToCustomer();
    } else {
      goToDistributor();
    }
  };

  /* =========================================================
     SCROLL
  ========================================================= */

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };

    handleScroll();

    window.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  /* =========================================================
     LOCK BODY SCROLL
  ========================================================= */

  useEffect(() => {
    if (typeof document === "undefined") return;

    if (mobileOpen) {
      const originalOverflow = document.body.style.overflow;

      document.body.style.overflow = "hidden";

      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [mobileOpen]);

  /* =========================================================
     CLOSE MOBILE MENU ON DESKTOP
  ========================================================= */

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
      }
    };

    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
    };
  }, []);

  /* =========================================================
     CLOSE DROPDOWN ON OUTSIDE CLICK
  ========================================================= */

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener(
        "mousedown",
        handleClickOutside
      );
    };
  }, []);

  /* =========================================================
     NAVIGATION MENUS
  ========================================================= */

  const menus = [
    {
      name: "SHOP",
      href: ROUTES.common.shop,
    },
    {
      name: "COLLECTIONS",
      href: ROUTES.common.shop,
    },
    {
      name: "SUPPORT",
      href: "/contact/",
    },
    {
      name: "FAQ",
      href: "/policies/faqs/",
    },
  ];

  /* =========================================================
     JOIN OPTIONS
  ========================================================= */

  const joinOptions = [
    {
      name: "Customer Login / Signup",
      description: "Shop, track orders & manage purchases",
      icon: FiUser,
      iconBg: "bg-blue-100",
      iconColor: "text-blue-700",
      type: "customer" as const,
    },
    {
      name: "Distributor Login / Signup",
      description: "Manage network, commissions & team",
      icon: FiUsers,
      iconBg: "bg-amber-100",
      iconColor: "text-amber-700",
      type: "distributor" as const,
    },
  ];

  const closeMobileMenu = () => {
    setMobileOpen(false);
  };

  /* =========================================================
     PROFILE UI (compact pill)
  ========================================================= */

  const renderProfile = (mobile = false) => {
    if (!account) return null;

    const isDistributor = account.type === "distributor";

    return (
      <button
        type="button"
        onClick={() => {
          if (mobile) setMobileOpen(false);
          setIsDropdownOpen(false);
          handleProfileClick();
        }}
        title={`Open ${isDistributor ? "Distributor" : "Customer"} dashboard`}
        className={`group flex min-w-0 items-center gap-2 rounded-full border border-[#F9C744]/25 bg-white/5 py-1 pl-1 pr-2.5 text-left backdrop-blur-sm transition-all duration-300 hover:border-[#F9C744]/60 hover:bg-white/10 ${
          mobile ? "flex-1" : ""
        }`}
      >
        <div className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#F9C744]/40 bg-[#F9C744]/15 text-[10px] font-semibold text-[#F9C744]">
          {account.image ? (
            <Image
              src={account.image}
              alt={account.name}
              fill
              unoptimized
              sizes="28px"
              className="object-cover"
            />
          ) : (
            <span>{getInitials(account.name)}</span>
          )}
        </div>

        <div className="min-w-0 flex-1 text-left leading-tight">
          <p className="max-w-[96px] truncate text-xs font-semibold text-white transition-colors group-hover:text-[#F9C744]">
            {account.name}
          </p>
          <p className="text-[8px] font-medium uppercase tracking-wider text-[#F9C744]/70">
            {isDistributor ? "Distributor" : "Customer"}
          </p>
        </div>

        <FiArrowRight className="h-3 w-3 shrink-0 text-[#F9C744] transition-transform group-hover:translate-x-0.5" />
      </button>
    );
  };

  /* =========================================================
     ALTERNATE ACCOUNT BUTTON (compact)
     The current account is a direct dashboard link. The other
     account is a separate adjacent login/signup button.
  ========================================================= */

  const renderAlternateAccountButton = (mobile = false) => {
    if (!account) return null;

    const alternateType: AccountType =
      account.type === "distributor" ? "customer" : "distributor";
    const alternateLabel =
      alternateType === "customer" ? "Customer Login" : "Distributor Login";

    return (
      <button
        type="button"
        onClick={() => handleJoinOption(alternateType)}
        className={`group flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#F9C744]/50 bg-gradient-to-r from-[#F9C744] to-[#E8B83E] font-semibold text-[#0A1628] shadow-md shadow-[#F9C744]/10 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[#F9C744]/25 ${
          mobile
            ? "h-9 max-w-[44%] px-3 text-[11px]"
            : "h-9 px-3.5 text-[11px]"
        }`}
      >
        {alternateType === "customer" ? (
          <FiUser className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <FiUsers className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="truncate capitalize">
          {mobile ? alternateType : alternateLabel}
        </span>
        <FiArrowRight className="h-3 w-3 shrink-0 transition-transform group-hover:translate-x-0.5" />
      </button>
    );
  };

  /* =========================================================
     ACCOUNT DROPDOWN
  ========================================================= */

  const renderAccountDropdown = (mobile = false) => {
    return (
      <div
        className={
          mobile
            ? "mt-2 w-full overflow-hidden rounded-2xl border border-[#F9C744]/20 bg-[#0A1628] shadow-2xl shadow-[#F9C744]/10"
            : "absolute right-0 top-full z-[10000] mt-3 w-[19rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#F9C744]/20 bg-[#0A1628] shadow-2xl shadow-[#F9C744]/10"
        }
      >
        <div className="border-b border-[#F9C744]/10 px-4 py-3">
          <p className="text-[10px] font-medium uppercase tracking-widest text-[#F9C744]">
            Welcome to IndieKonnect
          </p>
          <p className="mt-1 text-xs text-white/50">
            Choose your account type
          </p>
        </div>

        <div className="p-2">
          {joinOptions.map((option) => {
            const Icon = option.icon;

            return (
              <button
                key={option.type}
                type="button"
                onClick={() => handleJoinOption(option.type)}
                className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-300 hover:bg-white/5"
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${option.iconBg} transition-transform duration-300 group-hover:scale-110`}
                >
                  <Icon className={`h-4 w-4 ${option.iconColor}`} />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-white transition-colors group-hover:text-[#F9C744]">
                    {option.name}
                  </p>
                  <p className="truncate text-[11px] text-white/40">
                    {option.description}
                  </p>
                </div>

                <FiArrowRight className="h-4 w-4 shrink-0 text-[#F9C744]/40 transition-all duration-300 group-hover:translate-x-1 group-hover:text-[#F9C744]" />
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  /* =========================================================
     HEADER JSX
  ========================================================= */

  const headerEl = (
    <header
      className={`fixed inset-x-0 top-0 z-[9999] border-0 transition-all duration-500 ${
        scrolled || mobileOpen
          ? "bg-[#0A1628]/95 shadow-2xl shadow-[#F9C744]/5 backdrop-blur-xl"
          : "bg-gradient-to-b from-[#0A1628]/80 to-transparent"
      }`}
      style={{
        maxWidth: "100%",
        border: "none",
      }}
    >
      {/* Full-width container so the right-side buttons sit at the far right edge */}
      <div className="w-full px-3 sm:px-5 lg:px-6">
        <div className="relative flex h-[70px] items-center justify-between gap-3 sm:h-[80px]">

          {/* LOGO */}

          <Link
            href={ROUTES.common.home}
            className="group relative z-50 flex shrink-0 items-center"
            aria-label="IndieKonnect Home"
          >
            <div className="relative">
              <div className="absolute -inset-1 rounded-full bg-[#F9C744]/20 opacity-0 blur-xl transition-opacity duration-500 group-hover:opacity-100" />

              <Image
                src={Logo}
                alt="IndieKonnect"
                width={44}
                height={62}
                priority
                className="relative z-10 h-[36px] w-auto object-contain sm:h-[44px]"
              />
            </div>
          </Link>

          {/* DESKTOP MENU */}

          <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-6 lg:flex xl:gap-10">
            {menus.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                className="group relative whitespace-nowrap uppercase tracking-wider text-white/80 transition-all duration-300 hover:text-[#F9C744]"
                style={{
                  fontFamily: getFont("jost"),
                  fontWeight: FONT_WEIGHT.medium,
                  fontSize: "12px",
                  letterSpacing: "2px",
                }}
              >
                <span className="relative z-10 flex items-center gap-1.5">
                  {item.name}
                </span>

                <span className="absolute -bottom-1 left-0 h-[2px] w-0 bg-gradient-to-r from-[#F9C744] to-[#F9C744]/40 transition-all duration-300 group-hover:w-full group-hover:shadow-[0_0_15px_#F9C744]/50" />

                <span className="absolute -bottom-1 left-0 h-[2px] w-full bg-[#F9C744]/10" />
              </Link>
            ))}
          </nav>

          {/* RIGHT SIDE - DESKTOP (pushed to the far right) */}

          <div className="ml-auto hidden shrink-0 items-center justify-end lg:flex">
            <div className="relative flex items-center gap-2" ref={dropdownRef}>
              {account ? (
                <>
                  {renderProfile()}
                  {renderAlternateAccountButton()}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setIsDropdownOpen((prev) => !prev)}
                    aria-expanded={isDropdownOpen}
                    className="group relative flex h-9 items-center justify-center gap-1.5 overflow-hidden rounded-full px-4 text-xs font-medium transition-all duration-300 hover:scale-105"
                    style={{ fontFamily: getFont("jost") }}
                  >
                    <span className="absolute inset-0 rounded-full bg-gradient-to-r from-[#F9C744] to-[#E8B83E]" />
                    <span className="relative z-10 flex items-center gap-1.5 font-semibold text-[#0A1628]">
                      Join Now
                      <FiChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-300 ${
                          isDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </span>
                  </button>

                  {isDropdownOpen && renderAccountDropdown()}
                </>
              )}
            </div>
          </div>

          {/* MOBILE / TABLET MENU BUTTON */}

          <button
            type="button"
            onClick={() =>
              setMobileOpen((prev) => !prev)
            }
            className="relative z-50 ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-all duration-300 hover:bg-[#F9C744]/10 lg:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
          >
            {mobileOpen ? (
              <HiOutlineX
                size={26}
                className="text-[#F9C744]"
              />
            ) : (
              <HiOutlineMenuAlt3
                size={26}
                className="text-white"
              />
            )}
          </button>
        </div>
      </div>

      {/* MOBILE MENU */}

      {mobileOpen && (
        <div
          id="mobile-menu"
          className="absolute inset-x-0 top-[70px] flex flex-col border-t border-[#F9C744]/10 bg-[#0A1628] shadow-2xl sm:top-[80px] lg:hidden"
          style={{
            maxHeight: "calc(100dvh - 70px)",
            overflowY: "auto",
            WebkitOverflowScrolling: "touch",
          }}
        >
          {/* MOBILE NAVIGATION */}

          <div className="px-4 py-2">
            {menus.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                className="group flex items-center justify-between border-b border-white/5 px-2 py-5 text-white transition-all duration-300 hover:text-[#F9C744]"
                style={{
                  fontFamily: getFont("jost"),
                  fontSize: "14px",
                  letterSpacing: "2px",
                }}
                onClick={closeMobileMenu}
              >
                <span>{item.name}</span>

                <FiArrowRight className="h-4 w-4 text-white/20 transition-all duration-300 group-hover:translate-x-1 group-hover:text-[#F9C744]" />
              </Link>
            ))}
          </div>

          {/* MOBILE ACCOUNT ACCESS */}

          <div className="border-b border-[#F9C744]/10 px-4 py-5">
            <p className="mb-3 px-2 text-[10px] uppercase tracking-widest text-[#F9C744]">
              {account ? "My Account" : "Account Access"}
            </p>

            {account ? (
              <div className="flex items-center justify-end gap-2">
                {renderProfile(true)}
                {renderAlternateAccountButton(true)}
              </div>
            ) : (
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  aria-expanded={isDropdownOpen}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F9C744] to-[#E8B83E] px-5 text-sm font-semibold text-[#0A1628]"
                >
                  Join Now
                  <FiChevronDown
                    className={`h-4 w-4 transition-transform duration-300 ${
                      isDropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isDropdownOpen && renderAccountDropdown(true)}
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );

  /* =========================================================
     PORTAL
  ========================================================= */

  if (!mounted) return null;

  return createPortal(headerEl, document.body);
}
