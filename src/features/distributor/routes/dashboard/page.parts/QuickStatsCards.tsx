
"use client";

import { useMemo } from "react";

import {
  Coins,
  ShoppingBag,
  Wallet,
  TrendingUp,
} from "lucide-react";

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
   CURRENT SALES WEEK
========================================================= */

function getCurrentSalesWeek(dashboardData: unknown) {
  const calendar = trackObj(
    trackObj(dashboardData).sales_calendar
  );

  const weeks = trackList(calendar.all_months).flatMap(
    (month) => trackList(month.weeks)
  );

  const current =
    weeks.find((week) => week.is_current === true) ??
    trackObj(calendar.current_week);

  const year = Number(current.year ?? calendar.year);

  const week_no = Number(
    current.week_no ?? current.weekNo ?? current.week
  );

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
   MONEY HELPER
========================================================= */

function parseAmount(value: unknown): number | null {
  if (
    value === null ||
    value === undefined ||
    (typeof value !== "number" && typeof value !== "string")
  ) {
    return null;
  }

  if (String(value).trim() === "") return null;

  const amount = Number(
    String(value).replace(/[₹$,\s]/g, "")
  );

  return Number.isFinite(amount) ? amount : null;
}

function money(value: number | string | null | undefined) {
  const amount = parseAmount(value);

  if (amount === null) return "—";

  return `₹${formatNumber(amount)}`;
}

/* =========================================================
   WEEKLY CV TYPE
========================================================= */

type WeeklyCV = {
  year?: number | string | null;
  week_no?: number | string | null;
  week_label?: string | null;

  left_cv?: number | string | null;
  right_cv?: number | string | null;
  total_cv?: number | string | null;

  transaction_count?: number | string | null;

  status?: string | null;
};

type DashboardWithCV = ExtendedIgnite & {
  weekly_cv?: WeeklyCV | null;

  weekly_left_cv?: number | string | null;
  weekly_right_cv?: number | string | null;

  weekly_pairing_inr?: number | string | null;
};

/* =========================================================
   QUICK STATS CARDS
========================================================= */

export function QuickStatsCards({
  ignite,
}: {
  ignite?: IgniteDashboard | null;
}) {
  const info = ignite as DashboardWithCV | null | undefined;

  /* =======================================================
     SALES CALENDAR

     Used only for current week date information.
     No 60-second polling to avoid duplicate API requests.
  ======================================================= */

  const dashboardQuery = useGetUserDashboardQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });

  const currentWeek = useMemo(
    () => getCurrentSalesWeek(dashboardQuery.data?.data),
    [dashboardQuery.data?.data]
  );

  /* =======================================================
     WEEKLY CV FROM SELECTED DASHBOARD API RESPONSE
  ======================================================= */

  const weeklyCV = info?.weekly_cv;

  // Keep null as null. Never convert null into zero.

  const leftCV = parseAmount(weeklyCV?.left_cv);

  const rightCV = parseAmount(weeklyCV?.right_cv);

  const transactionCount = Math.max(
    0,
    Math.trunc(
      parseAmount(weeklyCV?.transaction_count) ?? 0
    )
  );

  /* =======================================================
     HISTORICAL CV AVAILABILITY

     If all CV values are null and transactions are zero,
     show Historical CV data unavailable.

     Explicit numeric zero is treated as valid data.
  ======================================================= */

  const hasCVValues =
    weeklyCV != null &&
    [
      weeklyCV.left_cv,
      weeklyCV.right_cv,
      weeklyCV.total_cv,
    ].some(
      (value) =>
        value !== null &&
        value !== undefined &&
        String(value).trim() !== ""
    );

  const hasHistoricalCVData =
    hasCVValues || transactionCount > 0;

  /* =======================================================
     WEEK INFORMATION
  ======================================================= */

  const weekNo =
    parseAmount(weeklyCV?.week_no) ??
    currentWeek?.week_no;

  const weekYear =
    parseAmount(weeklyCV?.year) ??
    currentWeek?.year;

  const weekLabel =
    weeklyCV?.week_label ||
    (weekNo && weekYear
      ? `Sales Week ${weekNo} · ${weekYear}`
      : "Current Sales Week");

  const showDateRange = Boolean(
    currentWeek &&
      currentWeek.start &&
      currentWeek.end &&
      currentWeek.week_no === weekNo &&
      currentWeek.year === weekYear
  );

  /* =======================================================
     EARNINGS CARDS

     Weekly Pairing now uses weekly_pairing_inr.
  ======================================================= */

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
      value: money(info?.weekly_pairing_inr),
      icon: TrendingUp,
      tone: "#8754BF",
      bg: "#F4EDFF",
    },
  ];

  const cardClass =
    "dashboard-card min-w-0 rounded-[16px] border border-[#E2E9F3] bg-white p-2.5 shadow-[0_4px_16px_rgba(36,55,90,.045)]";

  /* =======================================================
     UI
  ======================================================= */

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

        {/* ===============================================
            CASH WALLET, RETAIL PROFIT, WEEKLY PAIRING
        =============================================== */}

        {cards.map((item) => {
          const Icon = item.icon;

          return (
            <div key={item.label} className={cardClass}>
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-[12px] font-bold text-[#526179] sm:text-[13px]">
                  {item.label}
                </p>

                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
                  style={{
                    color: item.tone,
                    backgroundColor: item.bg,
                  }}
                >
                  <Icon size={18} strokeWidth={2} />
                </span>
              </div>

              <p className="dashboard-number mt-1.5 min-w-0 break-words text-[22px] font-extrabold leading-tight tracking-tight text-[#192944] sm:text-[26px]">
                {item.value}
              </p>
            </div>
          );
        })}

        {/* ===============================================
            WEEKLY CV CARD
        =============================================== */}

        <div className={cardClass}>

          {/* HEADER */}

          <div className="flex items-start justify-between gap-1.5">

            <div className="flex min-w-0 items-center gap-1.5">
              <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-[#F4EDFF] text-[#8754BF] sm:flex">
                <Coins size={16} strokeWidth={2} />
              </span>

              <p className="text-[12px] font-bold leading-tight text-[#526179] sm:text-[13px]">
                Weekly CV
              </p>
            </div>

            <div className="min-w-0 text-right">
              <p className="text-[10px] font-bold leading-tight text-[#526179]">
                {weekLabel}
              </p>

              {showDateRange && currentWeek && (
                <p className="mt-0.5 text-[9px] font-medium leading-tight text-[#8995A7]">
                  {trackDate(currentWeek.start)}
                  {" – "}
                  {trackDate(currentWeek.end)}
                </p>
              )}
            </div>
          </div>

          {/* LEFT AND RIGHT CV */}

          <div className="mt-2 grid grid-cols-2 gap-1.5">

            {/* LEFT CV */}

            <div className="min-w-0 rounded-[9px] bg-[#EAF8F0] px-2 py-1.5">
              <p className="text-[9px] font-extrabold uppercase tracking-wide text-[#168452]">
                Left CV
              </p>

              <p className="mt-0.5 break-words text-[15px] font-extrabold leading-tight text-[#0B855A] sm:text-[17px]">
                {leftCV === null
                  ? "N/A"
                  : formatCV(leftCV)}
              </p>
            </div>

            {/* RIGHT CV */}

            <div className="min-w-0 rounded-[9px] bg-[#EAF2FF] px-2 py-1.5">
              <p className="text-[9px] font-extrabold uppercase tracking-wide text-[#2B67C5]">
                Right CV
              </p>

              <p className="mt-0.5 break-words text-[15px] font-extrabold leading-tight text-[#2377E8] sm:text-[17px]">
                {rightCV === null
                  ? "N/A"
                  : formatCV(rightCV)}
              </p>
            </div>
          </div>

          {/* CV TRANSACTIONS / HISTORICAL DATA */}

          {!hasHistoricalCVData ? (
            <div className="mt-2 flex min-w-0 items-center gap-1.5 rounded-[9px] border border-[#F0DFB9] bg-[#FFFAEC] px-2.5 py-2">
              <Coins
                size={13}
                className="shrink-0 text-[#A36D15]"
              />

              <span className="min-w-0 text-[10px] font-bold leading-4 text-[#946516]">
                Historical CV data unavailable
              </span>
            </div>
          ) : (
            <div className="mt-2 flex items-center justify-between rounded-[9px] border border-[#E9E2F8] bg-[#F9F6FF] px-2.5 py-1.5">
              <div className="flex items-center gap-1.5">
                <Coins
                  size={13}
                  className="text-[#8754BF]"
                />

                <span className="text-[10px] font-bold text-[#68518D]">
                  CV Transactions
                </span>
              </div>

              <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#8754BF] shadow-sm">
                {transactionCount}
              </span>
            </div>
          )}

        </div>
      </div>
    </section>
  );
}
