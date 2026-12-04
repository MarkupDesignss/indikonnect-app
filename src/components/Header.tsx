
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

const CUSTOMER_HOME = "https://indiekonnect.com/home/";
const DISTRIBUTOR_HOME = "https://distributor.indiekonnect.com/home/";

type AccountType = "customer" | "distributor";

interface HeaderAccount {
  type: AccountType;
  name: string;
  image: string | null;
}

/* =========================================================
   ACCOUNT DATA HELPERS
========================================================= */

const getAccountFromStorage = (): HeaderAccount | null => {
  if (typeof window === "undefined") return null;

  try {
    const distributorToken = localStorage.getItem("distributor_token");
    const customerToken = localStorage.getItem("auth_token");

    const type: AccountType | null = distributorToken?.trim()
      ? "distributor"
      : customerToken?.trim()
        ? "customer"
        : null;

    if (!type) return null;

    const storageKey =
      type === "distributor"
        ? "distributor_user_data"
        : "user_data";

    const rawData = localStorage.getItem(storageKey);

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

  /* =========================================================
     LOAD ACCOUNT DATA
  ========================================================= */

  useEffect(() => {
    const syncAccount = () => {
      setAccount(getAccountFromStorage());
    };

    syncAccount();

    window.addEventListener("storage", syncAccount);
    window.addEventListener("focus", syncAccount);

    return () => {
      window.removeEventListener("storage", syncAccount);
      window.removeEventListener("focus", syncAccount);
    };
  }, []);

  /* =========================================================
     TOKEN CHECK
  ========================================================= */

  const hasAuthToken = (type: AccountType) => {
    if (typeof window === "undefined") return false;

    try {
      const token =
        type === "distributor"
          ? localStorage.getItem("distributor_token")
          : localStorage.getItem("auth_token");

      return Boolean(token && token.trim().length > 0);
    } catch (error) {
      console.error("Token check error:", error);
      return false;
    }
  };

  /* =========================================================
     CUSTOMER LOGIN / HOME
  ========================================================= */

  const goToCustomer = () => {
    const isLoggedIn = hasAuthToken("customer");

    if (isLoggedIn) {
      window.location.assign(CUSTOMER_HOME);
      return;
    }

    window.location.assign(
      `${getCustomerDomain()}${ROUTES.auth.customer.login}`
    );
  };

  /* =========================================================
     DISTRIBUTOR LOGIN / HOME
  ========================================================= */

  const goToDistributor = () => {
    const isLoggedIn = hasAuthToken("distributor");

    if (isLoggedIn) {
      window.location.assign(DISTRIBUTOR_HOME);
      return;
    }

    window.location.assign(
      `${getDistributorDomain()}${ROUTES.auth.distributor.login}`
    );
  };

  /* =========================================================
     PROFILE CLICK
  ========================================================= */

  const handleProfileClick = () => {
    if (!account) return;

    if (account.type === "customer") {
      window.location.assign(CUSTOMER_HOME);
    } else {
      window.location.assign(DISTRIBUTOR_HOME);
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
     FILTER ACCOUNT OPTIONS

     Logged-in customer:
     Show only distributor option.

     Logged-in distributor:
     Show only customer option.

     Guest:
     Show both options.
  ========================================================= */

  const availableJoinOptions = joinOptions.filter(
    (option) => !account || option.type !== account.type
  );

  /* =========================================================
     PROFILE UI
  ========================================================= */

  const renderProfile = (mobile = false) => {
    if (!account) return null;

    const isDistributor = account.type === "distributor";

    return (
      <button
        type="button"
        onClick={() => {
          if (mobile) {
            setMobileOpen(false);
            handleProfileClick();
          } else {
            setIsDropdownOpen((prev) => !prev);
          }
        }}
        title="Open your account"
        aria-expanded={!mobile && isDropdownOpen}
        className={`group flex items-center transition-all duration-300 ${
          mobile
            ? "w-full gap-3 rounded-xl bg-white/5 p-3 text-left hover:bg-white/10"
            : "gap-3 rounded-full border border-[#F9C744]/20 bg-white/5 py-1.5 pl-1.5 pr-4 hover:border-[#F9C744]/50 hover:bg-white/10"
        }`}
      >
        {/* PROFILE IMAGE */}

        <div
          className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#F9C744]/40 bg-[#F9C744]/15 font-semibold text-[#F9C744] ${
            mobile ? "h-11 w-11 text-sm" : "h-10 w-10 text-xs"
          }`}
        >
          {account.image ? (
            <Image
              src={account.image}
              alt={account.name}
              fill
              unoptimized
              sizes="44px"
              className="object-cover"
            />
          ) : (
            <span>{getInitials(account.name)}</span>
          )}
        </div>

        {/* ACCOUNT DETAILS */}

        <div className="min-w-0 flex-1 text-left">
          <p
            className={`truncate font-semibold text-white transition-colors group-hover:text-[#F9C744] ${
              mobile ? "text-sm" : "max-w-[150px] text-sm"
            }`}
          >
            {account.name}
          </p>

          <p className="text-[10px] font-medium uppercase tracking-wider text-[#F9C744]/70">
            {isDistributor ? "Distributor Account" : "Customer Account"}
          </p>
        </div>

        {mobile ? (
          <FiArrowRight className="h-4 w-4 shrink-0 text-[#F9C744]/60" />
        ) : (
          <FiChevronDown
            className={`h-4 w-4 shrink-0 text-[#F9C744] transition-transform duration-300 ${
              isDropdownOpen ? "rotate-180" : ""
            }`}
          />
        )}
      </button>
    );
  };

  /* =========================================================
     ACCOUNT DROPDOWN
  ========================================================= */

  const renderAccountDropdown = () => {
    return (
      <div className="absolute right-0 top-full z-[10000] mt-3 w-[20rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#F9C744]/20 bg-[#0A1628] shadow-2xl shadow-[#F9C744]/10">

        {/* DROPDOWN HEADER */}

        <div className="border-b border-[#F9C744]/10 px-4 py-3">
          <p className="text-[10px] font-medium uppercase tracking-widest text-[#F9C744]">
            {account
              ? `Welcome, ${account.name}`
              : "Welcome to IndieKonnect"}
          </p>

          <p className="mt-1 text-xs text-white/50">
            {account
              ? "Choose your account type"
              : "Choose your account type"}
          </p>
        </div>

        <div className="p-2">

          {/* CURRENT LOGGED-IN ACCOUNT */}

          {account && (
            <button
              type="button"
              onClick={() => {
                setIsDropdownOpen(false);
                handleProfileClick();
              }}
              className="group flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition-colors duration-300 hover:bg-white/5"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F9C744]/15">
                {account.image ? (
                  <span className="relative h-10 w-10 overflow-hidden rounded-full">
                    <Image
                      src={account.image}
                      alt={account.name}
                      fill
                      unoptimized
                      sizes="40px"
                      className="object-cover"
                    />
                  </span>
                ) : (
                  <span className="text-sm font-semibold text-[#F9C744]">
                    {getInitials(account.name)}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white group-hover:text-[#F9C744]">
                  My {account.type === "customer" ? "Customer" : "Distributor"} Account
                </p>

                <p className="text-xs text-white/40">
                  Go to your dashboard
                </p>
              </div>

              <FiArrowRight className="h-4 w-4 shrink-0 text-[#F9C744]/60" />
            </button>
          )}

          {/* ALTERNATE ACCOUNT / SIGNUP OPTIONS */}

          {availableJoinOptions.map((option) => {
            const Icon = option.icon;

            return (
              <button
                key={option.type}
                type="button"
                onClick={() => handleJoinOption(option.type)}
                className="group flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition-colors duration-300 hover:bg-white/5"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${option.iconBg} transition-transform duration-300 group-hover:scale-110`}
                >
                  <Icon className={`h-5 w-5 ${option.iconColor}`} />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white transition-colors group-hover:text-[#F9C744]">
                    {option.name}
                  </p>

                  <p className="truncate text-xs text-white/40">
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
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-[70px] items-center justify-between gap-3 sm:h-[80px]">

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

          {/* RIGHT SIDE - DESKTOP */}

          <div className="hidden shrink-0 items-center gap-4 lg:flex">
            <div className="relative" ref={dropdownRef}>

              {/* LOGGED IN PROFILE OR JOIN NOW */}

              {account ? (
                renderProfile()
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setIsDropdownOpen((prev) => !prev)
                  }
                  className="group relative flex items-center justify-center gap-2 overflow-hidden rounded-full px-5 py-2.5 text-sm font-medium transition-all duration-300 hover:scale-105 xl:px-6"
                  style={{
                    fontFamily: getFont("jost"),
                  }}
                >
                  <span className="absolute inset-0 rounded-full bg-gradient-to-r from-[#F9C744] to-[#F9C744]/80" />

                  <span className="relative z-10 flex items-center gap-2 font-semibold text-[#0A1628]">
                    Join Now

                    <FiChevronDown
                      className={`h-4 w-4 transition-transform duration-300 ${
                        isDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </span>
                </button>
              )}

              {/* SAME DROPDOWN FOR LOGGED-IN AND GUEST USERS */}

              {isDropdownOpen && renderAccountDropdown()}
            </div>
          </div>

          {/* MOBILE / TABLET MENU BUTTON */}

          <button
            type="button"
            onClick={() =>
              setMobileOpen((prev) => !prev)
            }
            className="relative z-50 ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-all duration-300 hover:bg-[#F9C744]/10 lg:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
          >
            {mobileOpen ? (
              <HiOutlineX
                size={28}
                className="text-[#F9C744]"
              />
            ) : (
              <HiOutlineMenuAlt3
                size={28}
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

          <div className="border-b border-[#F9C744]/10 px-4 py-6">
            <p className="mb-4 px-2 text-[10px] uppercase tracking-widest text-[#F9C744]">
              {account ? "My Account" : "Account Access"}
            </p>

            <div className="space-y-3">

              {/* LOGGED-IN PROFILE */}

              {account && renderProfile(true)}

              {/* CURRENT ACCOUNT IS NOT SHOWN AGAIN.
                  ONLY THE OTHER ACCOUNT TYPE IS SHOWN. */}

              {availableJoinOptions.map((option) => {
                const Icon = option.icon;

                return (
                  <button
                    key={option.type}
                    type="button"
                    onClick={() =>
                      handleJoinOption(option.type)
                    }
                    className="group flex w-full items-center gap-4 rounded-xl bg-white/5 p-3 text-left text-white transition-all duration-300 hover:bg-white/10"
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${option.iconBg}`}
                    >
                      <Icon
                        className={`h-5 w-5 ${option.iconColor}`}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {option.name}
                      </p>

                      <p className="text-xs text-white/40">
                        {option.description}
                      </p>
                    </div>

                    <FiArrowRight className="h-4 w-4 text-white/30" />
                  </button>
                );
              })}
            </div>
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
