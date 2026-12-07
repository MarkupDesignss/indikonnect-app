"use client";

import { useMemo } from "react";
import { Coins, ShoppingBag, Wallet, TrendingUp } from "lucide-react";

import {
  useGetUserDashboardQuery,
  type IgniteDashboard,
} from "@/lib/redux/api/distributor/userDashboardApi";

import {
  ExtendedIgnite,
  formatNumber,
  trackObj,
  trackList,
  trackDate,
} from "@/features/distributor/routes/dashboard/page.parts/support";

import { formatCV } from "@/features/distributor/routes/profile/pending-cv-breakdown/Penidngcv.parts/support";

/* =========================================================
   CURRENT SALES WEEK FROM BACKEND
========================================================= */
function getCurrentSalesWeek(dashboardData: unknown) {
  const calendar = trackObj(trackObj(dashboardData).sales_calendar);
  const weeks = trackList(calendar.all_months).flatMap((month) =>
    trackList(month.weeks),
  );

  const current =
    weeks.find((week) => week.is_current === true) ??
    trackObj(calendar.current_week);

  const year = Number(current.year ?? calendar.year);
  const week_no = Number(current.week_no ?? current.weekNo ?? current.week);

  if (
    !Number.isInteger(year) ||
    year <= 0 ||
    !Number.isInteger(week_no) ||
    week_no <= 0
  ) {
    return null;
  }

  return {
    year,
    week_no,
    start: String(current.start ?? ""),
    end: String(current.end ?? ""),
  };
}

/* =========================================================
   MONEY HELPERS
========================================================= */
function parseAmount(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (String(value).trim() === "") return null;
  const amount = Number(String(value).replace(/[₹$,\s]/g, ""));
  return Number.isFinite(amount) ? amount : null;
}

function money(value: number | string | null | undefined) {
  const amount = parseAmount(value);
  if (amount === null) return "—";
  return `₹${formatNumber(amount)}`;
}

/* =========================================================
   QUICK STATS CARDS
========================================================= */
export function QuickStatsCards({
  ignite,
}: {
  ignite?: IgniteDashboard | null;
}) {
  const info = ignite as ExtendedIgnite | null | undefined;

  const dashboardQuery = useGetUserDashboardQuery(undefined, {
    refetchOnMountOrArgChange: true,
    pollingInterval: 60000,
  });

  const currentWeek = useMemo(
    () => getCurrentSalesWeek(dashboardQuery.data?.data),
    [dashboardQuery.data?.data],
  );

  /* =========================================================
     DIRECTLY EXTRACT FLOATING CV FROM DASHBOARD API
  ========================================================= */
  // Aapke screenshot ke hisaab se yeh fields `ignite` object me hain
  const leftCV = Number((info as any)?.floating_cv_left ?? 0);
  const rightCV = Number((info as any)?.floating_cv_right ?? 0);
  const totalCV = leftCV + rightCV;

  /* =========================================================
     EXISTING 3 CARDS
  ========================================================= */
  const cards = [
    {
      label: "Cash Wallet",
      value: money(info?.cash_bal_inr),
      icon: Wallet,
      tone: "#0B855A",
      bg: "#E6F8F0",
    },
    {
      label: "Retail Profit",
      value: money(info?.retail_profit_usd),
      icon: ShoppingBag,
      tone: "#2B67C5",
      bg: "#EAF2FF",
    },
    {
      label: "Weekly Pairing",
      value: money(info?.weekly_pairing_usd),
      icon: TrendingUp,
      tone: "#8754BF",
      bg: "#F4EDFF",
    },
  ];

  return (
    <section
      id="earnings"
      aria-label="Dashboard earnings"
      className="mt-3 scroll-mt-3"
    >
      <h2 className="mb-2 text-[19px] font-extrabold tracking-tight text-[#1D2C46] sm:text-[22px]">
        Earnings
      </h2>

      <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
        {/* ============ EXISTING THREE CARDS ============ */}
        {cards.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="dashboard-card min-w-0 rounded-[19px] border border-[#E2E9F3] bg-white p-3 shadow-[0_6px_22px_rgba(36,55,90,.045)]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-[13px] font-bold text-[#526179]">
                  {item.label}
                </p>
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[13px]"
                  style={{ color: item.tone, backgroundColor: item.bg }}
                >
                  <Icon size={21} strokeWidth={2} />
                </span>
              </div>
              <p className="dashboard-number mt-2 min-w-0 break-words text-[23px] font-extrabold leading-tight tracking-tight text-[#192944] sm:text-[27px]">
                {item.value}
              </p>
            </div>
          );
        })}

        {/* =================================================
            FOURTH CARD - WEEKLY CV (Exact Old UI)
        ================================================= */}
        <div className="dashboard-card min-w-0 rounded-[19px] border border-[#E2E9F3] bg-white p-3 shadow-[0_6px_22px_rgba(36,55,90,.045)]">
          {/* HEADER */}
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 text-[13px] font-bold text-[#526179]">
              Weekly CV
            </p>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[13px] bg-[#F4EDFF] text-[#8754BF]">
              <Coins size={21} strokeWidth={2} />
            </span>
          </div>

          {/* CURRENT SALES WEEK */}
          <div className="mt-2">
            <p className="text-[10px] font-bold text-[#526179]">
              {currentWeek
                ? `Sales Week ${currentWeek.week_no} · ${currentWeek.year}`
                : "Current Sales Week"}
            </p>
            {currentWeek?.start && currentWeek?.end && (
              <p className="mt-0.5 text-[10px] text-[#8995A7]">
                {trackDate(currentWeek.start)} – {trackDate(currentWeek.end)}
              </p>
            )}
          </div>

          {/* LEFT AND RIGHT CV */}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="min-w-0 rounded-[11px] bg-[#EAF8F0] px-2 py-2.5">
              <p className="text-[9px] font-extrabold uppercase tracking-wide text-[#168452]">
                Left CV
              </p>
              <p className="mt-1 break-words text-[15px] font-extrabold leading-tight text-[#0B855A] sm:text-[17px]">
                {formatCV(leftCV)}
              </p>
            </div>

            <div className="min-w-0 rounded-[11px] bg-[#EAF2FF] px-2 py-2.5">
              <p className="text-[9px] font-extrabold uppercase tracking-wide text-[#2B67C5]">
                Right CV
              </p>
              <p className="mt-1 break-words text-[15px] font-extrabold leading-tight text-[#2377E8] sm:text-[17px]">
                {formatCV(rightCV)}
              </p>
            </div>
          </div>

          {/* TOTAL CV */}
          <div className="mt-2.5 flex min-w-0 items-center justify-between gap-2 border-t border-[#EDF0F5] pt-2.5">
            <span className="text-[10px] font-bold text-[#77869A]">
              Total CV
            </span>
            <span className="min-w-0 break-words text-right text-[17px] font-extrabold text-[#192944]">
              {formatCV(totalCV)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
