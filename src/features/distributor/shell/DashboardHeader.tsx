
"use client";

import { NewYearLogoSpark } from "@/components/seasonal/NewYearDecor";
import NewYearRibbon from "@/components/seasonal/NewYearRibbon";
import { useHydrated } from "@/lib/hooks/useHydrated";
import { useGetHeaderQuery } from "@/lib/redux/api/headerApi";

import {
  DASHBOARD_WEEK_CHANGE_EVENT,
  useGetUserDashboardQuery,
} from "@/lib/redux/api/distributor/userDashboardApi";

import { Download, Menu } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { TrackingSearchSelect } from "@/features/distributor/routes/dashboard/page.parts/TrackingSearchSelect";

import {
  trackDate,
  trackList,
  trackObj,
} from "@/features/distributor/routes/dashboard/page.parts/support";

// =====================================================
// INTERFACE
// =====================================================

interface DashboardHeaderProps {
  distributorId?: string;
}

// =====================================================
// CONSTANTS
// =====================================================

const MOBILE_SIDEBAR_EVENT = "open-distributor-sidebar";

const NAVY = "#0E1B3D";

const CATALOGUE_API =
  "https://www.indiekonnect.com/backend/api/catalogues";

const SELECTED_WEEK_STORAGE_KEY =
  "distributor_dashboard_selected_week";

// =====================================================
// GET SALES WEEKS
// =====================================================

function getSalesWeeks(dashboardData: unknown) {
  const calendar = trackObj(
    trackObj(dashboardData).sales_calendar
  );

  const weeks = trackList(calendar.all_months)
    .flatMap((month) =>
      trackList(month.weeks).flatMap((week) => {
        const weekNo = Number(week.week_no);

        const year = Number(
          week.year ?? calendar.year
        );

        if (
          !Number.isInteger(weekNo) ||
          weekNo <= 0 ||
          !Number.isInteger(year) ||
          year <= 0
        ) {
          return [];
        }

        return [
          {
            weekNo,
            year,
            start: String(week.start ?? ""),
            end: String(week.end ?? ""),
            isCurrent: week.is_current === true,
          },
        ];
      })
    )
    .filter(
      (week, index, array) =>
        array.findIndex(
          (other) =>
            other.year === week.year &&
            other.weekNo === week.weekNo
        ) === index
    )
    .sort(
      (a, b) =>
        a.year - b.year ||
        a.weekNo - b.weekNo
    );

  return weeks;
}

// =====================================================
// DASHBOARD HEADER
// =====================================================

export default function DashboardHeader(
  _props: DashboardHeaderProps
) {
  const mounted = useHydrated();

  const {
    data: headerData,
    isLoading: isHeaderLoading,
  } = useGetHeaderQuery();

  // ===================================================
  // DASHBOARD SALES CALENDAR API
  // Only used to load available weeks.
  // No unnecessary polling.
  // ===================================================

  const dashboardQuery = useGetUserDashboardQuery(
    undefined,
    {
      skip: !mounted,
      refetchOnMountOrArgChange: true,
    }
  );

  const weeks = useMemo(
    () => getSalesWeeks(dashboardQuery.data?.data),
    [dashboardQuery.data?.data]
  );

  // ===================================================
  // SELECTED WEEK STATE
  // ===================================================

  const [selectedWeek, setSelectedWeek] =
    useState("");

  const [isDownloading, setIsDownloading] =
    useState(false);

  // ===================================================
  // CURRENT WEEK
  // ===================================================

  const currentWeek = weeks.find(
    (week) => week.isCurrent
  );

  const currentYear =
    currentWeek?.year ??
    weeks[weeks.length - 1]?.year;

  // ===================================================
  // RESTORE PREVIOUSLY SELECTED WEEK
  //
  // On refresh:
  // 1. Read saved year/week.
  // 2. Validate against API sales calendar.
  // 3. Restore the dropdown.
  // 4. Dispatch event to reload dashboard.
  //
  // Current week will be the default only when
  // there is no valid saved selection.
  // ===================================================

  useEffect(() => {
    if (!mounted || weeks.length === 0) return;

    try {
      const savedWeek = localStorage.getItem(
        SELECTED_WEEK_STORAGE_KEY
      );

      if (!savedWeek) return;

      const savedWeekData = weeks.find(
        (week) =>
          `${week.year}-${week.weekNo}` === savedWeek
      );

      // Saved week does not exist in the latest calendar.
      if (!savedWeekData) {
        localStorage.removeItem(
          SELECTED_WEEK_STORAGE_KEY
        );

        setSelectedWeek("");

        return;
      }

      // Restore previously selected week.
      setSelectedWeek(savedWeek);

      // Reload dashboard using saved week.
      window.dispatchEvent(
        new CustomEvent(DASHBOARD_WEEK_CHANGE_EVENT, {
          detail: {
            year: savedWeekData.year,
            week_no: savedWeekData.weekNo,
          },
        })
      );
    } catch (error) {
      console.error(
        "Unable to restore selected dashboard week:",
        error
      );
    }
  }, [mounted, weeks]);

  // ===================================================
  // SELECTED YEAR
  // ===================================================

  const selectedParts = selectedWeek.split("-");

  const savedYear = Number(selectedParts[0]);

  const savedWeekNo = Number(selectedParts[1]);

  const hasValidSavedSelection = weeks.some(
    (week) =>
      week.year === savedYear &&
      week.weekNo === savedWeekNo
  );

  const year = hasValidSavedSelection
    ? savedYear
    : currentYear;

  // ===================================================
  // WEEKS OF SELECTED YEAR
  // ===================================================

  const weeksOfYear = weeks.filter(
    (week) => week.year === year
  );

  const orderedWeeksOfYear = [...weeksOfYear].sort(
    (a, b) => {
      if (a.isCurrent !== b.isCurrent) {
        return a.isCurrent ? -1 : 1;
      }

      if (!currentWeek) {
        return b.weekNo - a.weekNo;
      }

      const aIsPast =
        a.weekNo < currentWeek.weekNo;

      const bIsPast =
        b.weekNo < currentWeek.weekNo;

      if (aIsPast && bIsPast) {
        return b.weekNo - a.weekNo;
      }

      if (aIsPast !== bIsPast) {
        return aIsPast ? -1 : 1;
      }

      return a.weekNo - b.weekNo;
    }
  );

  // ===================================================
  // FINAL DROPDOWN VALUE
  //
  // Saved week gets priority.
  // Otherwise current week is selected by default.
  // ===================================================

  const selectedWeekNo = hasValidSavedSelection
    ? String(savedWeekNo)
    : String(
        orderedWeeksOfYear[0]?.weekNo ?? ""
      );

  // ===================================================
  // LOGO
  // ===================================================

  const logoUrl =
    headerData?.data?.logo?.logo ?? "";

  const logoAlt = "IndieKonnect";

  // ===================================================
  // OPEN MOBILE SIDEBAR
  // ===================================================

  const handleOpenSidebar = () => {
    window.dispatchEvent(
      new Event(MOBILE_SIDEBAR_EVENT)
    );
  };

  // ===================================================
  // HANDLE WEEK SELECTION
  //
  // Save selected week before dispatching event.
  // This ensures selected week survives page refresh.
  // ===================================================

  const handleWeekChange = (nextWeekNo: string) => {
    const nextWeek = Number(nextWeekNo);

    if (
      !Number.isInteger(year) ||
      !Number.isInteger(nextWeek) ||
      nextWeek <= 0
    ) {
      return;
    }

    const selected = weeks.find(
      (week) =>
        week.year === year &&
        week.weekNo === nextWeek
    );

    if (!selected) return;

    const storageValue =
      `${selected.year}-${selected.weekNo}`;

    // Update dropdown.
    setSelectedWeek(storageValue);

    // Save selected year and week.
    try {
      localStorage.setItem(
        SELECTED_WEEK_STORAGE_KEY,
        storageValue
      );
    } catch (error) {
      console.error(
        "Unable to save selected dashboard week:",
        error
      );
    }

    // Trigger dashboard API.
    window.dispatchEvent(
      new CustomEvent(DASHBOARD_WEEK_CHANGE_EVENT, {
        detail: {
          year: selected.year,
          week_no: selected.weekNo,
        },
      })
    );
  };

  // ===================================================
  // DOWNLOAD CATALOGUE
  // ===================================================

  const handleDownload = async () => {
    if (isDownloading) return;

    try {
      setIsDownloading(true);

      const catalogueResponse = await fetch(
        CATALOGUE_API,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
          cache: "no-store",
        }
      );

      if (!catalogueResponse.ok) {
        throw new Error(
          `API failed: ${catalogueResponse.status}`
        );
      }

      const catalogueResult =
        await catalogueResponse.json();

      const catalogue =
        catalogueResult?.data?.data?.[0];

      if (!catalogue?.file_url) {
        throw new Error("Catalogue not found");
      }

      const fileUrl = catalogue.file_url;

      const fileName =
        catalogue.file_name ||
        "KONNECTO-Product-Catalogue.pdf";

      const link = document.createElement("a");

      link.href = fileUrl;
      link.download = fileName;
      link.target = "_blank";
      link.rel = "noopener noreferrer";

      document.body.appendChild(link);

      link.click();

      document.body.removeChild(link);
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Download failed";

      console.error("Download error:", error);

      window.alert(
        `Catalogue download failed.\n\n${errorMessage}`
      );
    } finally {
      window.setTimeout(() => {
        setIsDownloading(false);
      }, 800);
    }
  };

  // ===================================================
  // LOGO RENDER
  // ===================================================

  const renderLogo = (mobile = false) => {
    if (isHeaderLoading) {
      return (
        <div
          className={`animate-pulse rounded-lg bg-[#E9EDF2] ${
            mobile
              ? "h-9 w-[65px]"
              : "h-11 w-[120px]"
          }`}
        />
      );
    }

    if (!logoUrl) return null;

    return (
      <span className="relative inline-block">
      <Image
        src={logoUrl}
        alt={logoAlt}
        width={120}
        height={44}
        priority
        unoptimized
        sizes={mobile ? "65px" : "120px"}
        className={
          mobile
            ? "h-9 w-[65px] object-contain"
            : "h-11 w-[120px] object-contain"
        }
      />
      <NewYearLogoSpark />
      </span>
    );
  };

  // ===================================================
  // UI
  // ===================================================

  return (
    <>
      <header
        style={{
          fontFamily: "'Lato', sans-serif",
        }}
        className="relative z-30 w-full min-w-0 border-b border-[#E9EDF2] bg-white"
      >
        <style>
          {`
            @import url('https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,300;0,400;0,700;0,900;1,400&display=swap');
          `}
        </style>

        <div
          className="
            flex w-full min-w-0 flex-col gap-3
            px-3 py-3
            sm:px-4
            lg:grid lg:min-h-[72px]
            lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]
            lg:items-center lg:gap-4
            lg:px-6 lg:py-0
          "
        >
          {/* MOBILE MENU AND LOGO */}

          <div className="flex min-w-0 items-center gap-2 lg:justify-self-start">
            <button
              type="button"
              onClick={handleOpenSidebar}
              aria-label="Open navigation menu"
              aria-controls="distributor-sidebar"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5E9EF] bg-white text-[#0E1B3D] transition-colors hover:bg-[#F7F8FA] focus:outline-none focus:ring-2 focus:ring-[#0E1B3D]/20 lg:hidden"
            >
              <Menu
                size={20}
                strokeWidth={2}
              />
            </button>

            <Link
              href="/"
              aria-label="Go to home"
              className="ml-auto flex shrink-0 items-center justify-center min-[420px]:flex lg:hidden"
            >
              {renderLogo(true)}
            </Link>
          </div>

          {/* DESKTOP CENTER LOGO */}

          <Link
            href="/"
            aria-label="Go to home"
            className="hidden items-center justify-center lg:flex"
          >
            {renderLogo(false)}
          </Link>

          {/* SALES WEEK AND DOWNLOAD */}

          <div className="flex w-full min-w-0 items-center gap-2 lg:w-auto lg:justify-self-end">

            {/* SALES WEEK SELECTOR */}

            <div className="relative min-w-0 flex-1 lg:w-[300px] lg:flex-none">
              <TrackingSearchSelect
                options={orderedWeeksOfYear.map(
                  (week) => ({
                    value: String(week.weekNo),

                    label: `Week ${week.weekNo} (${trackDate(
                      week.start
                    )} – ${trackDate(
                      week.end
                    )} ${week.year})${
                      week.isCurrent
                        ? " · Current"
                        : ""
                    }`,
                  })
                )}
                value={selectedWeekNo}
                disabled={!weeksOfYear.length}
                placeholder={
                  dashboardQuery.isLoading || !mounted
                    ? "Loading sales week..."
                    : "Select week"
                }
                searchPlaceholder="Search week number or date..."
                onChange={handleWeekChange}
              />
            </div>

            {/* DOWNLOAD CATALOGUE */}

            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              aria-busy={isDownloading}
              aria-label={
                isDownloading
                  ? "Downloading catalogue"
                  : "Download catalogue"
              }
              title="Download Catalogue"
              className={`flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-3 text-[11px] font-semibold text-white transition-all sm:px-3.5 lg:px-5 lg:text-xs ${
                isDownloading
                  ? "cursor-not-allowed opacity-70"
                  : "active:scale-[0.98] hover:brightness-110"
              }`}
              style={{
                backgroundColor: `var(--ik-pine, ${NAVY})`,
                boxShadow: `0 6px 18px -8px ${NAVY}66`,
              }}
            >
              <Download
                size={15}
                strokeWidth={2}
                className={
                  isDownloading
                    ? "animate-pulse"
                    : ""
                }
              />

              <span className="hidden min-[420px]:inline lg:hidden">
                {isDownloading
                  ? "Downloading..."
                  : "Catalogue"}
              </span>

              <span className="hidden lg:inline">
                {isDownloading
                  ? "Downloading..."
                  : "Download Catalogue"}
              </span>
            </button>
          </div>
        </div>
      </header>
      {/* Page-wise New Year greeting (renders nothing when the theme is off) */}
      <NewYearRibbon />
    </>
  );
}
