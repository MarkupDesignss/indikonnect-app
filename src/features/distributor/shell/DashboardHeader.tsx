"use client";

import { useHydrated } from "@/lib/hooks/useHydrated";
import { useGetHeaderQuery } from "@/lib/redux/api/headerApi";
import { useGetUserDashboardQuery } from "@/lib/redux/api/distributor/userDashboardApi";
import { Download, Menu } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { TrackingSearchSelect } from "@/features/distributor/routes/dashboard/page.parts/TrackingSearchSelect";
import {
  trackDate,
  trackList,
  trackObj,
} from "@/features/distributor/routes/dashboard/page.parts/support";

interface DashboardHeaderProps {
  distributorId?: string;
}

const MOBILE_SIDEBAR_EVENT = "open-distributor-sidebar";
const NAVY = "#0E1B3D";
const CATALOGUE_API = "https://www.indiekonnect.com/backend/api/catalogues";

// Match DashboardTrackingCenter's sales week source and label exactly.
function getSalesWeeks(dashboardData: unknown) {
  const calendar = trackObj(trackObj(dashboardData).sales_calendar);
  const weeks = trackList(calendar.all_months)
    .flatMap((month) =>
      trackList(month.weeks).flatMap((w) => {
        const weekNo = Number(w.week_no);
        const year = Number(w.year ?? calendar.year);
        if (!Number.isFinite(weekNo) || weekNo <= 0 || !Number.isFinite(year)) {
          return [];
        }
        return [
          {
            weekNo,
            year,
            start: String(w.start ?? ""),
            end: String(w.end ?? ""),
            isCurrent: w.is_current === true,
          },
        ];
      }),
    )
    .filter(
      (w, i, arr) =>
        arr.findIndex(
          (other) => other.year === w.year && other.weekNo === w.weekNo,
        ) === i,
    )
    .sort((a, b) => a.year - b.year || a.weekNo - b.weekNo);

  return weeks;
}

export default function DashboardHeader(_props: DashboardHeaderProps) {
  const mounted = useHydrated();
  const { data: headerData, isLoading } = useGetHeaderQuery();
  const dashboardQuery = useGetUserDashboardQuery(undefined, {
    skip: !mounted,
    refetchOnMountOrArgChange: true,
    pollingInterval: 60000,
  });

  const weeks = useMemo(
    () => getSalesWeeks(dashboardQuery.data?.data),
    [dashboardQuery.data?.data],
  );
  const currentWeek = weeks.find((w) => w.isCurrent);
  const [selectedWeek, setSelectedWeek] = useState("");

  // Match Tracking Center's default sales year and week order.
  const year = currentWeek?.year ?? weeks[weeks.length - 1]?.year;
  const weeksOfYear = weeks.filter((w) => w.year === year);
  const orderedWeeksOfYear = [...weeksOfYear].sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    if (!currentWeek) return b.weekNo - a.weekNo;
    const aIsPast = a.weekNo < currentWeek.weekNo;
    const bIsPast = b.weekNo < currentWeek.weekNo;
    if (aIsPast && bIsPast) return b.weekNo - a.weekNo;
    if (aIsPast !== bIsPast) return aIsPast ? -1 : 1;
    return a.weekNo - b.weekNo;
  });
  const weekNo = weeksOfYear.some(
    (w) => `${w.year}-${w.weekNo}` === selectedWeek,
  )
    ? selectedWeek.split("-")[1]
    : String(orderedWeeksOfYear[0]?.weekNo ?? "");

  const logoUrl = headerData?.data?.logo?.logo ?? "";
  const logoAlt = "IndieKonnect";
  const [isDownloading, setIsDownloading] = useState(false);

  const handleOpenSidebar = () => {
    window.dispatchEvent(new Event(MOBILE_SIDEBAR_EVENT));
  };

  // -------------------------------------------------
  // DOWNLOAD CATALOGUE
  // -------------------------------------------------

  const handleDownload = async () => {
    if (isDownloading) return;

    try {
      setIsDownloading(true);

      const catalogueResponse = await fetch(CATALOGUE_API, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (!catalogueResponse.ok) {
        throw new Error(`API failed: ${catalogueResponse.status}`);
      }

      const catalogueResult = await catalogueResponse.json();

      const catalogue = catalogueResult?.data?.data?.[0];

      if (!catalogue?.file_url) {
        throw new Error("Catalogue not found");
      }

      const fileUrl = catalogue.file_url;

      const fileName = catalogue.file_name || "KONNECTO-Product-Catalogue.pdf";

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
        error instanceof Error ? error.message : "Download failed";

      console.error("Download error:", error);

      window.alert(`Catalogue download failed.\n\n${errorMessage}`);
    } finally {
      setTimeout(() => {
        setIsDownloading(false);
      }, 800);
    }
  };

  const renderLogo = (mobile = false) => {
    if (isLoading) {
      return (
        <div
          className={`animate-pulse rounded-lg bg-[#E9EDF2] ${
            mobile ? "h-9 w-[65px]" : "h-11 w-[120px]"
          }`}
        />
      );
    }

    if (!logoUrl) return null;

    return (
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
    );
  };

  // =================================================
  // UI
  // =================================================

  return (
    <>
      <header
        style={{
          fontFamily: "'Lato', sans-serif",
        }}
        className="relative z-30 w-full min-w-0 border-b border-[#E9EDF2] bg-white"
      >
        <style>{`
                    @import url('https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,300;0,400;0,700;0,900;1,400&display=swap');
                `}</style>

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
          {/* ================================= */}
          {/* TOP ROW: MOBILE MENU + ID + LOGO */}
          {/* ================================= */}

          <div className="flex min-w-0 items-center gap-2 lg:justify-self-start">
            {/* Mobile hamburger */}
            <button
              type="button"
              onClick={handleOpenSidebar}
              aria-label="Open navigation menu"
              aria-controls="distributor-sidebar"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5E9EF] bg-white text-[#0E1B3D] transition-colors hover:bg-[#F7F8FA] focus:outline-none focus:ring-2 focus:ring-[#0E1B3D]/20 lg:hidden"
            >
              <Menu size={20} strokeWidth={2} />
            </button>

            {/* Compact logo for smaller screens */}
            <Link
              href="/"
              aria-label="Go to home"
              className="ml-auto flex shrink-0 items-center justify-center min-[420px]:flex lg:hidden"
            >
              {renderLogo(true)}
            </Link>
          </div>

          {/* ================================= */}
          {/* DESKTOP CENTER LOGO */}
          {/* ================================= */}

          <Link
            href="/"
            aria-label="Go to home"
            className="hidden items-center justify-center lg:flex"
          >
            {renderLogo(false)}
          </Link>

          {/* ================================= */}
          {/* SALES WEEK + DOWNLOAD CONTROLS */}
          {/* ================================= */}

          <div className="flex w-full min-w-0 items-center gap-2 lg:w-auto lg:justify-self-end">
            {/* Same searchable Sales Week dropdown as Tracking Center */}
            <div className="relative min-w-0 flex-1 lg:w-[300px] lg:flex-none">
              <TrackingSearchSelect
                options={orderedWeeksOfYear.map((w) => ({
                  value: String(w.weekNo),
                  label: `Week ${w.weekNo} (${trackDate(w.start)} – ${trackDate(w.end)} ${w.year})${w.isCurrent ? " · Current" : ""}`,
                }))}
                value={weekNo}
                disabled={!weeksOfYear.length}
                placeholder={
                  dashboardQuery.isLoading || !mounted
                    ? "Loading sales week..."
                    : "Select week"
                }
                searchPlaceholder="Search week number or date..."
                onChange={(nextWeekNo) => {
                  setSelectedWeek(`${year}-${nextWeekNo}`);
                }}
              />
            </div>

            {/* Download catalogue */}
            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              aria-busy={isDownloading}
              aria-label={
                isDownloading ? "Downloading catalogue" : "Download catalogue"
              }
              title="Download Catalogue"
              className={`flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-3 text-[11px] font-semibold text-white transition-all sm:px-3.5 lg:px-5 lg:text-xs ${
                isDownloading
                  ? "cursor-not-allowed opacity-70"
                  : "active:scale-[0.98] hover:brightness-110"
              }`}
              style={{
                backgroundColor: NAVY,
                boxShadow: `0 6px 18px -8px ${NAVY}66`,
              }}
            >
              <Download
                size={15}
                strokeWidth={2}
                className={isDownloading ? "animate-pulse" : ""}
              />

              <span className="hidden min-[420px]:inline lg:hidden">
                {isDownloading ? "Downloading..." : "Catalogue"}
              </span>

              <span className="hidden lg:inline">
                {isDownloading ? "Downloading..." : "Download Catalogue"}
              </span>
            </button>
          </div>
        </div>
      </header>
    </>
  );
}
