
"use client";

import { useHydrated } from "@/lib/hooks/useHydrated";
import { ny } from "@/config/newyear.config";
import { NewYearLogoSpark } from "@/components/seasonal/NewYearDecor";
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

/* =========================================================
   HEADER COMPONENT
========================================================= */

export default function Header() {
  const mounted = useHydrated();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const desktopDropdownRef = useRef<HTMLDivElement>(null);
  const mobileDropdownRef = useRef<HTMLDivElement>(null);

  /* =========================================================
     CUSTOMER LOGIN
  ========================================================= */

  const goToCustomer = () => {
    const customerDomain = getCustomerDomain().replace(/\/+$/, "");

    window.location.assign(
      `${customerDomain}${ROUTES.auth.customer.login}`
    );
  };

  /* =========================================================
     DISTRIBUTOR LOGIN
  ========================================================= */

  const goToDistributor = () => {
    const distributorDomain = getDistributorDomain().replace(/\/+$/, "");

    window.location.assign(
      `${distributorDomain}${ROUTES.auth.distributor.login}`
    );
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
    if (typeof document === "undefined" || !mobileOpen) return;

    const originalOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [mobileOpen]);

  /* =========================================================
     CLOSE MOBILE MENU ON DESKTOP
  ========================================================= */

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
        setIsDropdownOpen(false);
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
      const target = event.target as Node;

      const clickedDesktop =
        desktopDropdownRef.current?.contains(target);

      const clickedMobile =
        mobileDropdownRef.current?.contains(target);

      if (!clickedDesktop && !clickedMobile) {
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
     CLOSE DROPDOWN ON ESCAPE
  ========================================================= */

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsDropdownOpen(false);
        setMobileOpen(false);
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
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
      name: "Distributor Login / Signup",
      description: "Manage network, commissions & team",
      icon: FiUsers,
      iconBg: "bg-amber-100",
      iconColor: "text-amber-700",
      type: "distributor" as const,
    },
    {
      name: "Customer Login / Signup",
      description: "Shop, track orders & manage purchases",
      icon: FiUser,
      iconBg: "bg-blue-100",
      iconColor: "text-blue-700",
      type: "customer" as const,
    },
    
  ];

  /* =========================================================
     CLOSE MOBILE MENU
  ========================================================= */

  const closeMobileMenu = () => {
    setMobileOpen(false);
    setIsDropdownOpen(false);
  };

  /* =========================================================
     JOIN NOW DROPDOWN
  ========================================================= */

  const renderAccountDropdown = (mobile = false) => (
    <div
      className={
        mobile
          ? "mt-2 w-full overflow-hidden rounded-2xl border border-[#F9C744]/20 bg-[#0A1628] shadow-2xl shadow-[#F9C744]/10"
          : "absolute right-0 top-full z-[10000] mt-3 w-[19rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#F9C744]/20 bg-[#0A1628] shadow-2xl shadow-[#F9C744]/10"
      }
    >
      {/* DROPDOWN HEADER */}

      <div className="border-b border-[#F9C744]/10 px-4 py-3">
        <p className="text-[10px] font-medium uppercase tracking-widest text-[#F9C744]">
          Welcome to IndieKonnect
        </p>

        <p className="mt-1 text-xs text-white/50">
          Choose your account type
        </p>
      </div>

      {/* OPTIONS */}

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
                <Icon
                  className={`h-4 w-4 ${option.iconColor}`}
                />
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

  /* =========================================================
     HEADER JSX
  ========================================================= */

  const headerEl = (
    <header
      className={`${ny("ik-ny-landingnav")} fixed inset-x-0 top-0 z-[9999] border-0 transition-all duration-500 ${
        scrolled || mobileOpen
          ? "bg-[#0A1628]/95 shadow-2xl shadow-[#F9C744]/5 backdrop-blur-xl"
          : "bg-gradient-to-b from-[#0A1628]/80 to-transparent"
      }`}
      style={{
        maxWidth: "100%",
        border: "none",
      }}
    >
      {/* MAX WIDTH 7XL CONTAINER */}

      <div className="mx-auto w-full max-w-7xl px-3 sm:px-5 lg:px-6">
        <div className="relative flex h-[70px] items-center justify-between gap-3 sm:h-[80px]">

          {/* LOGO */}

          <Link
            href={ROUTES.common.home}
            className="group relative z-50 flex shrink-0 items-center"
            aria-label="IndieKonnect Home"
          >
            <div className="relative">
              <div className="absolute -inset-1 rounded-full bg-[#F9C744]/20 opacity-0 blur-xl transition-opacity duration-500 group-hover:opacity-100" />
              <NewYearLogoSpark />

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

          {/* DESKTOP JOIN NOW BUTTON */}

          <div className="ml-auto hidden shrink-0 items-center justify-end lg:flex">
            <div
              className="relative"
              ref={desktopDropdownRef}
            >
              <button
                type="button"
                onClick={() =>
                  setIsDropdownOpen((prev) => !prev)
                }
                aria-expanded={isDropdownOpen}
                aria-haspopup="true"
                className="group relative flex h-9 items-center justify-center gap-1.5 overflow-hidden rounded-full px-4 text-xs font-medium transition-all duration-300 hover:scale-105"
                style={{
                  fontFamily: getFont("jost"),
                }}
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
            </div>
          </div>

          {/* MOBILE / TABLET MENU BUTTON */}

          <button
            type="button"
            onClick={() => {
              setMobileOpen((prev) => !prev);
              setIsDropdownOpen(false);
            }}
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

          {/* MOBILE JOIN NOW */}

          <div className="border-b border-[#F9C744]/10 px-4 py-5">
            <p className="mb-3 px-2 text-[10px] uppercase tracking-widest text-[#F9C744]">
              Account Access
            </p>

            <div
              className="relative"
              ref={mobileDropdownRef}
            >
              <button
                type="button"
                onClick={() =>
                  setIsDropdownOpen((prev) => !prev)
                }
                aria-expanded={isDropdownOpen}
                aria-haspopup="true"
                className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F9C744] to-[#E8B83E] px-5 text-sm font-semibold text-[#0A1628] transition-all duration-300 hover:shadow-lg hover:shadow-[#F9C744]/20"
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
