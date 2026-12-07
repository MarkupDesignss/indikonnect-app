
"use client";

import { useMemo } from "react";
import {
  Coins,
  ShoppingBag,
  Wallet,
  TrendingUp,
  Loader2,
} from "lucide-react";

import type { IgniteDashboard } from "@/lib/redux/api/distributor/userDashboardApi";

import {
  ExtendedIgnite,
  formatNumber,
} from "@/features/distributor/routes/dashboard/page.parts/support";

import { useGetPairingsQuery } from "@/lib/redux/api/distributor/pairingsApi";

/* =========================================================
   CURRENT ISO WEEK
========================================================= */

function getCurrentWeek() {
  const date = new Date();

  const current = new Date(
    Date.UTC(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    )
  );

  const day = current.getUTCDay() || 7;

  current.setUTCDate(current.getUTCDate() + 4 - day);

  const year = current.getUTCFullYear();

  const yearStart = new Date(Date.UTC(year, 0, 1));

  const week_no = Math.ceil(
    ((current.getTime() - yearStart.getTime()) / 86400000 + 1) /
      7
  );

  return { year, week_no };
}

/* =========================================================
   WEEKLY COMMISSION HELPERS

   Supports common left/right earning field names.
   CV fields are intentionally excluded.
========================================================= */

function findSideAmount(
  record: unknown,
  side: "left" | "right"
): number | null {
  if (!record || typeof record !== "object") {
    return null;
  }

  const obj = record as Record<string, unknown>;

  const candidates = [
    `${side}_commission_inr`,
    `${side}_commission`,
    `${side}_commission_amount`,
    `${side}_earning_inr`,
    `${side}_earning`,
    `${side}_earning_amount`,
    `${side}_pairing_commission`,
    `${side}_pairing_amount`,
    `${side}_amount_inr`,
    `${side}_amount`,
    `${side}_income`,
    `${side}_bonus`,
  ];

  const normalize = (key: string) =>
    key.toLowerCase().replace(/[^a-z0-9]/g, "");

  const normalizedCandidates = candidates.map(normalize);

  for (const [key, value] of Object.entries(obj)) {
    if (
      normalizedCandidates.includes(normalize(key)) &&
      value !== null &&
      value !== undefined &&
      value !== ""
    ) {
      const amount = Number(
        String(value).replace(/[₹,\s]/g, "")
      );

      if (Number.isFinite(amount)) {
        return amount;
      }
    }
  }

  // Check nested objects when commission data is nested.
  for (const value of Object.values(obj)) {
    if (value && typeof value === "object") {
      const nested = findSideAmount(value, side);

      if (nested !== null) {
        return nested;
      }
    }
  }

  return null;
}

function getWeeklyEarnings(data: unknown[]) {
  let leftTotal = 0;
  let rightTotal = 0;

  let hasLeft = false;
  let hasRight = false;

  data.forEach((record) => {
    const left = findSideAmount(record, "left");
    const right = findSideAmount(record, "right");

    if (left !== null) {
      leftTotal += left;
      hasLeft = true;
    }

    if (right !== null) {
      rightTotal += right;
      hasRight = true;
    }
  });

  return {
    left: hasLeft ? leftTotal : null,
    right: hasRight ? rightTotal : null,
    total:
      hasLeft && hasRight
        ? leftTotal + rightTotal
        : null,
  };
}

/* =========================================================
   COMPONENT
========================================================= */

export function QuickStatsCards({
  ignite,
}: {
  ignite?: IgniteDashboard | null;
}) {
  const info = ignite as ExtendedIgnite | null | undefined;

  const currentWeek = useMemo(
    () => getCurrentWeek(),
    []
  );

  /* =========================================================
     WEEKLY PAIRINGS API
  ========================================================= */

  const {
    data: pairingResponse,
    isFetching: pairingLoading,
    isError: pairingError,
  } = useGetPairingsQuery({
    year: currentWeek.year,
    week_no: currentWeek.week_no,
  });

  const weeklyEarnings = useMemo(() => {
    if (
      !pairingResponse?.success ||
      !Array.isArray(pairingResponse.data)
    ) {
      return {
        left: null,
        right: null,
        total: null,
      };
    }

    return getWeeklyEarnings(pairingResponse.data);
  }, [pairingResponse]);

  const money = (
    value: number | string | null | undefined
  ) =>
    value == null || value === ""
      ? "—"
      : `₹${formatNumber(value)}`;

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

        {/* EXISTING THREE CARDS */}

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
                  style={{
                    color: item.tone,
                    backgroundColor: item.bg,
                  }}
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
            FOURTH CARD - WEEKLY COMMISSION
        ================================================= */}

        <div className="dashboard-card min-w-0 rounded-[19px] border border-[#E2E9F3] bg-white p-3 shadow-[0_6px_22px_rgba(36,55,90,.045)]">

          {/* HEADER */}

          <div className="flex items-center justify-between gap-2">

            <p className="min-w-0 text-[13px] font-bold text-[#526179]">
              Weekly Commission
            </p>

            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[13px] bg-[#F4EDFF] text-[#8754BF]">
              <Coins size={21} strokeWidth={2} />
            </span>

          </div>

          {/* WEEK INFO */}

          <div className="mt-2 flex items-center justify-between gap-1">

            <span className="text-[9px] font-bold uppercase tracking-wide text-[#8995A7]">
              Week {currentWeek.week_no}
            </span>

            <span className="text-[9px] font-semibold text-[#8995A7]">
              {currentWeek.year}
            </span>

          </div>

          {/* LEFT / RIGHT EARNINGS */}

          <div className="mt-2 grid grid-cols-2 gap-2">

            <div className="min-w-0 rounded-[11px] bg-[#EAF8F0] px-2 py-2.5">

              <p className="text-[9px] font-extrabold uppercase tracking-wide text-[#168452]">
                Left Earning
              </p>

              <p className="mt-1 break-words text-[15px] font-extrabold leading-tight text-[#0B855A] sm:text-[17px]">
                {pairingLoading
                  ? "..."
                  : money(weeklyEarnings.left)}
              </p>

            </div>

            <div className="min-w-0 rounded-[11px] bg-[#EAF2FF] px-2 py-2.5">

              <p className="text-[9px] font-extrabold uppercase tracking-wide text-[#2B67C5]">
                Right Earning
              </p>

              <p className="mt-1 break-words text-[15px] font-extrabold leading-tight text-[#2377E8] sm:text-[17px]">
                {pairingLoading
                  ? "..."
                  : money(weeklyEarnings.right)}
              </p>

            </div>

          </div>

          {/* TOTAL */}

          <div className="mt-2.5 flex min-w-0 items-center justify-between gap-2 border-t border-[#EDF0F5] pt-2.5">

            <span className="text-[10px] font-bold text-[#77869A]">
              Total Earning
            </span>

            <span className="min-w-0 break-words text-right text-[17px] font-extrabold text-[#192944]">
              {pairingLoading
                ? "..."
                : money(weeklyEarnings.total)}
            </span>

          </div>

          {/* API STATUS */}

          {pairingLoading && (
            <div className="mt-2 flex items-center gap-1.5 text-[9px] text-[#8793A3]">
              <Loader2 size={11} className="animate-spin" />
              Loading weekly commission...
            </div>
          )}

          {pairingError && (
            <p className="mt-2 text-[9px] font-semibold text-[#C23B32]">
              Unable to load weekly commission
            </p>
          )}

        </div>

      </div>
    </section>
  );
}
