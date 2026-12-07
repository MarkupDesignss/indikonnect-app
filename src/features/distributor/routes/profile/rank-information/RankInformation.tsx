"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Info,
  LayoutGrid,
  Loader2,
  RefreshCw,
  Timer,
  TrendingUp,
  UserRound,
  Wallet,
  ShoppingBag,
  Coins,
  Layers,
  IndianRupee,
} from "lucide-react";
import { useGetDistributorStatsQuery } from "@/lib/redux/api/distributor/distributorStatsApi";
import type {
  DistributorRank,
  DistributorStatsData,
  RankCondition,
  RankProgress,
} from "@/lib/redux/api/distributor/distributorStatsApi";

import Loding from "@/components/common/Loding";

type Props = { variant?: "cv" | "commission" };
type ConditionEntry = { key: string; condition: RankCondition; label?: string };
type ApiBlocking = {
  key: string;
  label?: string;
  current?: RankCondition["current"];
  required?: RankCondition["required"];
};
type RankSummaryFields = {
  current_rank_name?: string | null;
  next_rank_name?: string | null;
  rank_progress_percent?: number | string | null;
  next_rank_blocking?: ApiBlocking[] | null;
};

const readNumber = (v: unknown): number | null => {
  if (typeof v !== "number" && typeof v !== "string") return null;
  if (typeof v === "string" && !v.trim()) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const number = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const fmt = (v: unknown) =>
  readNumber(v) === null
    ? "—"
    : number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const money = (v: unknown) =>
  readNumber(v) === null
    ? "—"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
      }).format(number(v));
const pct = (current: number, required: number) =>
  required > 0 ? Math.max(0, Math.min(100, (current / required) * 100)) : 100;
const title = (text: string) =>
  text.replace(/[_-]/g, " ").replace(/\b\w/g, (a) => a.toUpperCase());
const isDownline = (key: string) => key.startsWith("downlines_");

/** True only for downline conditions whose required is 0. */
const isHiddenDownline = (key: string, condition: RankCondition) =>
  isDownline(key) && readNumber(condition.required) === 0;

/** Keep all API conditions for the count, including zero-required downlines. */
const allConditionsOf = (rank?: DistributorRank | null): ConditionEntry[] =>
  Object.entries(rank?.conditions ?? {})
    .filter(
      (entry): entry is [string, RankCondition] =>
        !!entry[1] && typeof entry[1] === "object" && "required" in entry[1],
    )
    .map(([key, condition]) => ({ key, condition }));

const conditionsOf = (rank?: DistributorRank | null): ConditionEntry[] =>
  allConditionsOf(rank).filter(
    ({ key, condition }) => !isHiddenDownline(key, condition),
  );

const rankName = (no: number | null | undefined, ranks: DistributorRank[]) =>
  no && number(no) > 0
    ? (ranks.find((r) => number(r.rank_no) === number(no))?.name ??
      `Rank ${no}`)
    : "Not ranked";

const orderedRanks = (progress: RankProgress) =>
  [...(progress.ranks ?? [])].sort(
    (a, b) => number(a.rank_no) - number(b.rank_no),
  );

const sameName = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

function getRankModel(data: DistributorStatsData, progress: RankProgress) {
  const summary = data as DistributorStatsData & RankSummaryFields;
  const ranks = orderedRanks(progress);
  const currentNo = readNumber(progress.current?.rank_no);
  const currentName =
    summary.current_rank_name?.trim() ||
    (currentNo === null
      ? "Unavailable"
      : rankName(progress.current?.rank_no, ranks));
  const currentRank = ranks.find((r) => sameName(r.name, currentName));
  const titleNo = currentNo ?? readNumber(currentRank?.rank_no);

  // The next title can already be qualified for, but not yet awarded.
  // Do not skip it just because rank.met is true.
  const apiNextName = summary.next_rank_name;
  const next =
    typeof apiNextName === "string" && apiNextName.trim()
      ? (ranks.find((r) => sameName(r.name, apiNextName)) ?? null)
      : apiNextName === null || apiNextName === ""
        ? null
        : titleNo === null
          ? null
          : (ranks.find((r) => number(r.rank_no) > titleNo) ?? null);
  const nextName =
    typeof apiNextName === "string" && apiNextName.trim()
      ? apiNextName.trim()
      : (next?.name ?? null);
  const noNext =
    !nextName &&
    (apiNextName === null ||
      apiNextName === "" ||
      (titleNo !== null &&
        ranks.length > 0 &&
        !ranks.some((r) => number(r.rank_no) > titleNo)));

  const defined = allConditionsOf(next);
  const blocking = Array.isArray(summary.next_rank_blocking)
    ? summary.next_rank_blocking.filter(
        (item) => !!item && typeof item.key === "string" && item.key.trim(),
      )
    : null;
  const blockers = new Map((blocking ?? []).map((item) => [item.key, item]));
  const all = defined.map(({ key, condition }): ConditionEntry => {
    const blocker = blockers.get(key);
    return {
      key,
      label: blocker?.label,
      condition: {
        ...condition,
        current: blocker?.current ?? condition.current,
        required: blocker?.required ?? condition.required,
        met: blocking !== null ? !blockers.has(key) : condition.met,
      },
    };
  });
  // An API blocker may exist even if the corresponding rank definition is absent.
  for (const [key, blocker] of blockers) {
    if (!all.some((entry) => entry.key === key)) {
      all.push({
        key,
        label: blocker.label,
        condition: {
          current: blocker.current,
          required: blocker.required,
          met: false,
        } as RankCondition,
      });
    }
  }

  const entries = all.filter(
    ({ key, condition }) => !isHiddenDownline(key, condition),
  );
  const pending = entries.filter(({ condition }) => condition.met === false);
  const met = entries.filter(({ condition }) => condition.met === true);
  const total = defined.length > 0 ? all.length : null;
  const completed =
    total === null
      ? null
      : all.filter(({ condition }) => condition.met === true).length;
  const apiPercent = readNumber(summary.rank_progress_percent);
  const percent =
    apiPercent !== null
      ? Math.max(0, Math.min(100, apiPercent))
      : total && completed !== null
        ? Math.round((completed / total) * 100)
        : null;
  const allMet =
    blocking !== null
      ? blocking.length === 0 && (percent === null || percent === 100)
      : total !== null && completed === total && percent === 100;
  return {
    ranks,
    currentName,
    currentNo: titleNo,
    next,
    nextName,
    noNext,
    entries,
    pending,
    met,
    total,
    completed,
    percent,
    allMet,
  };
}

type RankModel = ReturnType<typeof getRankModel>;

const displayedCurrent = (key: string, condition: RankCondition) => {
  const current = readNumber(condition.current);
  const required = readNumber(condition.required);
  // This is requirement progress, not the distributor's total network size.
  return isDownline(key) &&
    current !== null &&
    required !== null &&
    required > 0
    ? Math.max(0, Math.min(current, required))
    : condition.current;
};

const conditionProgress = (key: string, condition: RankCondition) =>
  `${fmt(displayedCurrent(key, condition))} / ${fmt(condition.required)}`;

function rankStatus(rank: DistributorRank, model: RankModel) {
  const achieved =
    model.currentNo !== null && number(rank.rank_no) <= model.currentNo;
  return {
    achieved,
    met: achieved || rank.met === true,
    text: achieved
      ? "Achieved"
      : rank.met === true
        ? "Requirements met"
        : "Pending",
  };
}

const conditionLabel = (key: string) =>
  (
    ({
      steps: "Steps",
      direct_cv: "Direct CV per annum",
      downlines_one_below: "Downlines (one rank below)",
      downlines_two_below: "Downlines (two ranks below)",
      tenure: "Consecutive months",
    }) as Record<string, string>
  )[key] ?? title(key);

/**
 * Readable detail for a condition. Zero-required downlines return "" so
 * callers can skip them.
 */
function conditionDetail(
  key: string,
  condition: RankCondition,
  ranks: DistributorRank[],
) {
  const required = readNumber(condition.required);
  if (required === null) return "Requirement unavailable";

  if (isDownline(key)) {
    if (required === 0) return "";
    const rank =
      condition.rank_no && number(condition.rank_no) > 0
        ? ` with ${rankName(condition.rank_no, ranks)} rank or above`
        : "";
    return `${fmt(required)} downline${required === 1 ? "" : "s"}${rank}`;
  }

  const requirement = fmt(required);
  if (key === "tenure")
    return `${requirement} consecutive month${required === 1 ? "" : "s"}`;
  if (key === "direct_cv") return `${requirement} Direct CV required`;
  if (key === "steps") return `${requirement} steps required`;
  return `${requirement} required`;
}

function ProgressBar({
  value,
  className = "",
}: {
  value: number;
  className?: string;
}) {
  return (
    <div
      className={`h-[8px] w-full overflow-hidden rounded-full bg-[#e9ebf2] ${className}`}
    >
      <div
        className="h-full rounded-full bg-[#4353aa] transition-[width] duration-500"
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

function Chip({ met, text }: { met: boolean; text?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        met ? "bg-[#e3f7eb] text-[#13804e]" : "bg-[#fff3df] text-[#bf790c]"
      }`}
    >
      {met ? <CheckCircle2 size={13} /> : <Clock3 size={13} />}
      {text ?? (met ? "Met" : "Pending")}
    </span>
  );
}

function SmallMetric({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="min-w-0 rounded-[13px] border border-[#e0e5ee] bg-[#f8f9fc] p-3">
      <p className="text-[10px] font-semibold uppercase leading-4 text-[#697487]">
        {label}
      </p>
      <p className="mt-1 break-words text-[14px] font-bold text-[#151b2b]">
        {value}
      </p>
      {sub && <p className="mt-0.5 text-[11px] text-[#697487]">{sub}</p>}
    </div>
  );
}

function AccountCard({
  data,
  progress,
  model,
}: {
  data: DistributorStatsData;
  progress: RankProgress;
  model: RankModel;
}) {
  const currentName = model.currentName;
  const eligibleName = rankName(
    progress.current?.eligible_rank_no,
    progress.ranks ?? [],
  );
  return (
    <section className="rounded-[17px] border border-[#e0e5ef] bg-white p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef1fb] text-[#4254a9]">
          <UserRound size={20} />
        </div>
        <div className="min-w-0">
          <p className="break-all text-[14px] font-bold text-[#172033]">
            {data.distributor_id || "Distributor"}
          </p>
          <p className="mt-0.5 break-words text-[14px] text-[#697487]">
            {data.full_name || "—"}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <SmallMetric label="Title rank" value={currentName} />
        <SmallMetric label="Eligible rank" value={eligibleName} />
        <SmallMetric
          label="Account type"
          value={data.account_type ? title(data.account_type) : "—"}
        />
        <SmallMetric label="Total CV" value={`${fmt(data.total_cv)} CV`} />
      </div>
    </section>
  );
}

function NextProgressCard({ model }: { model: RankModel }) {
  const { nextName, completed, total, percent, pending, allMet, noNext } =
    model;
  return (
    <section className="flex min-h-[282px] flex-col rounded-[17px] border border-[#e0e5ef] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#172033]">
          <TrendingUp size={19} className="text-[#4053aa]" />
          Next rank progress
        </h2>
        {nextName && (
          <span className="rounded-full bg-[#faebdb] px-3 py-1 text-[11px] font-semibold text-[#977044]">
            {nextName}
          </span>
        )}
      </div>
      {nextName ? (
        <>
          <div className="mt-6">
            <p className="text-[13px] font-semibold text-[#667085]">
              Requirements met
            </p>
            <div className="mt-1 flex items-end justify-between gap-3">
              <span className="text-[32px] font-bold leading-none text-[#151b2b]">
                {total !== null ? `${completed} / ${total}` : "—"}
              </span>
              <span className="text-[19px] font-bold text-[#4053aa]">
                {percent !== null ? `${fmt(percent)}%` : "—"}
              </span>
            </div>
            {percent !== null && (
              <ProgressBar value={percent} className="mt-3" />
            )}
          </div>
          <div className="mt-auto pt-7">
            <p className="mb-2 text-[10px] font-semibold uppercase text-[#697487]">
              Still to complete
            </p>
            <div className="flex flex-wrap gap-2">
              {pending.length ? (
                pending.map(({ key, condition, label }) => (
                  <span
                    key={key}
                    className="rounded-lg bg-[#fff2e1] px-2.5 py-1.5 text-[11px] font-semibold text-[#ac6a16]"
                  >
                    {label || conditionLabel(key)}{" "}
                    {conditionProgress(key, condition)}
                  </span>
                ))
              ) : allMet ? (
                <Chip met text="All requirements met" />
              ) : (
                <p className="text-[12px] text-[#697487]">
                  No visible pending requirements.
                </p>
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="mt-8 rounded-xl bg-[#f8f9fc] p-4 text-[13px] font-semibold text-[#697487]">
          {noNext
            ? "All available title ranks have been achieved."
            : "Next rank data unavailable."}
        </div>
      )}
    </section>
  );
}

// Sales-month boundaries come from rank_progress.sales_month, not the
// standard calendar month. The API uses the Friday 23:30 IST rollover.
type SalesMonth = {
  year?: number | string;
  month_no?: number | string;
  label?: string;
  start_date?: string;
  end_date?: string;
};

type SalesMonthWindow = {
  label: string;
  start: number;
  end: number;
  startLabel: string;
  endLabel: string;
};

const IST_OFFSET = 330 * 60_000;
const DAY_MS = 86_400_000;
const DEFAULT_SALES_ROLLOVER = "23:30:00";

function salesDateMidnight(value?: string): number {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const stamp = Date.parse(`${value}T00:00:00+05:30`);
  if (!Number.isFinite(stamp)) return NaN;
  return new Date(stamp + IST_OFFSET).toISOString().slice(0, 10) === value
    ? stamp
    : NaN;
}

function salesRolloverMs(data: DistributorStatsData): number {
  const period = (
    data as DistributorStatsData & {
      sales_period?: { start?: string; end?: string } | null;
    }
  ).sales_period;
  const match = period?.start?.match(/(?:T| )(\d{2}:\d{2}:\d{2})/);
  const time = match?.[1] ?? DEFAULT_SALES_ROLLOVER;
  const [hours, minutes, seconds] = time.split(":").map(Number);
  if (hours > 23 || minutes > 59 || seconds > 59) {
    return (23 * 60 + 30) * 60_000;
  }
  return (hours * 3600 + minutes * 60 + seconds) * 1000;
}

function getSalesMonthWindow(
  progress: RankProgress,
  data: DistributorStatsData,
): SalesMonthWindow | null {
  const month = (
    progress as RankProgress & {
      sales_month?: SalesMonth | null;
    }
  ).sales_month;
  if (!month) return null;

  const startDate = salesDateMidnight(month.start_date);
  const endDate = salesDateMidnight(month.end_date);
  if (
    !Number.isFinite(startDate) ||
    !Number.isFinite(endDate) ||
    endDate < startDate
  ) {
    return null;
  }

  const rollover = salesRolloverMs(data);
  const start = startDate - DAY_MS + rollover;
  const end = endDate + rollover;
  const dateFormat = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const year = Number(month.year);
  const monthNo = Number(month.month_no);
  const label =
    Number.isInteger(year) &&
    year >= 1000 &&
    year <= 9999 &&
    Number.isInteger(monthNo) &&
    monthNo >= 1 &&
    monthNo <= 12
      ? new Intl.DateTimeFormat("en-IN", {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(Date.UTC(year, monthNo - 1, 1)))
      : month.label || "Current sales month";
  return {
    label,
    start,
    end,
    startLabel: dateFormat.format(start),
    endLabel: dateFormat.format(end - 1000),
  };
}

function useISTSalesCountdown(period: SalesMonthWindow | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, []);

  if (now === null || !period) return null;
  const seconds = Math.ceil(Math.max(0, period.end - now) / 1000);
  return {
    elapsed: pct(now - period.start, period.end - period.start),
    expired: now >= period.end,
    days: Math.floor(seconds / 86400),
    hours: Math.floor(seconds / 3600) % 24,
    minutes: Math.floor(seconds / 60) % 60,
    seconds: seconds % 60,
  };
}

function CalendarCard({
  period,
  onPeriodEnd,
}: {
  period: SalesMonthWindow | null;
  onPeriodEnd: () => void;
}) {
  const clock = useISTSalesCountdown(period);
  const refreshedEnd = useRef<number | null>(null);
  const expired = clock?.expired ?? false;
  const periodEnd = period?.end;

  useEffect(() => {
    if (
      expired &&
      periodEnd !== undefined &&
      refreshedEnd.current !== periodEnd
    ) {
      refreshedEnd.current = periodEnd;
      onPeriodEnd();
    }
  }, [expired, periodEnd, onPeriodEnd]);

  return (
    <section className="flex min-h-[282px] flex-col rounded-[17px] border border-[#e0e5ef] bg-white p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#172033]">
        <Timer size={19} className="text-[#4353aa]" />
        Time left this sales month
      </h2>
      <p className="mt-2 text-[12px] text-[#697487]">
        {period
          ? `Sales period: ${period.startLabel} – ${period.endLabel}`
          : "Sales month dates unavailable"}
      </p>
      <div className="mt-5 grid grid-cols-4 gap-2">
        {(["Days", "Hours", "Minutes", "Seconds"] as const).map((unit, i) => {
          const n = clock
            ? [clock.days, clock.hours, clock.minutes, clock.seconds][i]
            : 0;
          return (
            <div
              key={unit}
              className="rounded-[13px] border border-[#e0e5ef] bg-[#f8f9fc] px-1 py-3 text-center"
            >
              <p className="text-[clamp(18px,2.1vw,29px)] font-bold leading-tight tabular-nums text-[#171d2d]">
                {clock ? String(n).padStart(2, "0") : "--"}
              </p>
              <p className="mt-1 text-[10px] text-[#697487]">{unit}</p>
            </div>
          );
        })}
      </div>
      <div className="mt-auto pt-6">
        <div className="mb-2 flex justify-between text-[11px] text-[#697487]">
          <span>Sales month elapsed</span>
          <span>{clock ? `${Math.round(clock.elapsed)}%` : "—"}</span>
        </div>
        <ProgressBar value={clock?.elapsed ?? 0} />
        <p className="mt-2 text-[10px] text-[#8b93a3]">
          {!period
            ? "Refresh to load the sales calendar from the server."
            : expired
              ? "Sales month closed. Refresh if the new period is not available yet."
              : "Countdown follows the rank sales calendar (IST)."}
        </p>
      </div>
    </section>
  );
}

function RequirementsCard({ model }: { model: RankModel }) {
  const { nextName, entries, completed, total, currentName, noNext, ranks } =
    model;
  if (!nextName)
    return (
      <section className="rounded-[17px] border border-[#e0e5ef] bg-white p-6">
        <h2 className="text-[18px] font-bold">Rank requirements</h2>
        <p className="mt-3 text-[13px] text-[#697487]">
          {noNext
            ? "All available title ranks achieved."
            : "Rank requirements unavailable."}
        </p>
      </section>
    );

  return (
    <section className="rounded-[17px] border border-[#e0e5ef] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e9ebf1] pb-5">
        <div>
          <h2 className="text-[18px] font-bold text-[#172033]">
            {nextName} requirements
          </h2>
          <p className="mt-1 text-[12px] text-[#697487]">
            Your next rank after {currentName}
          </p>
        </div>
        {total !== null && (
          <span className="text-[12px] text-[#697487]">
            {completed} of {total} met
          </span>
        )}
      </div>
      {entries.length ? (
        entries.map(({ key, condition, label }) => (
          <div
            key={key}
            className="border-b border-[#e9ebf1] py-4 last:border-0 last:pb-0"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-[13px] font-semibold text-[#172033]">
                  {label || conditionLabel(key)}
                </h3>
                <p className="mt-1 text-[12px] text-[#697487]">
                  {conditionProgress(key, condition)}
                  {isDownline(key) && condition.rank_no
                    ? ` · ${rankName(condition.rank_no, ranks)} rank or above`
                    : ""}
                </p>
              </div>
              <Chip
                met={condition.met === true}
                text={condition.met == null ? "Unavailable" : undefined}
              />
            </div>
            {number(condition.required) > 0 &&
              readNumber(condition.current) !== null && (
                <ProgressBar
                  className="mt-3"
                  value={pct(
                    number(condition.current),
                    number(condition.required),
                  )}
                />
              )}
          </div>
        ))
      ) : (
        <p className="py-5 text-[13px] text-[#697487]">
          No visible rank conditions available.
        </p>
      )}
      {total !== null && entries.length < total && (
        <p className="mt-4 text-[11px] leading-5 text-[#697487]">
          Zero-required downlines are included in the API requirement count but
          hidden from this list.
        </p>
      )}
    </section>
  );
}

function ActionCard({ model }: { model: RankModel }) {
  const { nextName, pending, met, allMet, noNext, ranks } = model;
  if (!nextName)
    return (
      <section className="rounded-[17px] border border-[#e0e5ef] bg-white p-6">
        <h2 className="text-[18px] font-bold">What to do next</h2>
        <p className="mt-3 text-[13px] text-[#168255]">
          {noNext
            ? "You have achieved all available title ranks."
            : "Next rank data unavailable."}
        </p>
      </section>
    );
  const focus = pending[0];
  const remaining =
    focus &&
    readNumber(focus.condition.required) !== null &&
    readNumber(focus.condition.current) !== null
      ? Math.max(
          0,
          number(focus.condition.required) - number(focus.condition.current),
        )
      : null;
  return (
    <section className="rounded-[17px] border border-[#e0e5ef] bg-white p-5 sm:p-6">
      <h2 className="text-[18px] font-bold text-[#172033]">What to do next</h2>
      <p className="mt-1 text-[12px] text-[#697487]">To reach {nextName}</p>
      {focus ? (
        <div className="mt-5 rounded-[13px] border border-[#e0e5ee] bg-[#f8f9fc] p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase text-[#697487]">
                Still to complete
              </p>
              <p className="mt-2 text-[14px] font-semibold text-[#172033]">
                {focus.label || conditionLabel(focus.key)}:{" "}
                {remaining === null || remaining === 0
                  ? "Pending API confirmation"
                  : `${fmt(remaining)} more`}
              </p>
            </div>
            <p className="whitespace-nowrap text-[19px] font-bold text-[#172033]">
              {fmt(displayedCurrent(focus.key, focus.condition))}
              <span className="text-[12px] font-normal text-[#697487]">
                {" "}
                / {fmt(focus.condition.required)}
              </span>
            </p>
          </div>
          {readNumber(focus.condition.current) !== null &&
            number(focus.condition.required) > 0 && (
              <ProgressBar
                className="mt-3"
                value={pct(
                  number(focus.condition.current),
                  number(focus.condition.required),
                )}
              />
            )}
          <div className="mt-2 flex justify-between gap-3 text-[11px] text-[#697487]">
            <span>
              {fmt(displayedCurrent(focus.key, focus.condition))} completed
            </span>
            <span>{fmt(focus.condition.required)} required</span>
          </div>
        </div>
      ) : (
        <div
          className={`mt-5 rounded-xl p-4 text-[13px] font-semibold ${allMet ? "bg-[#e8f7ee] text-[#168255]" : "bg-[#f8f9fc] text-[#697487]"}`}
        >
          {allMet
            ? "All requirements met. Rank advancement follows the backend status."
            : "No visible pending requirements."}
        </div>
      )}
      {!!pending.length && (
        <div className="mt-5">
          <p className="text-[10px] font-semibold uppercase text-[#697487]">
            Pending requirements
          </p>
          <div className="mt-3 space-y-3">
            {pending.map(({ key, condition, label }) => (
              <div
                key={key}
                className="flex items-start gap-2 text-[12px] text-[#354052]"
              >
                <Clock3 size={15} className="mt-0.5 shrink-0 text-[#c28224]" />
                <span>
                  {label || conditionLabel(key)}:{" "}
                  {conditionDetail(key, condition, ranks)} ·{" "}
                  {conditionProgress(key, condition)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {!!met.length && (
        <div className="mt-6">
          <p className="text-[10px] font-semibold uppercase text-[#697487]">
            Already met
          </p>
          <div className="mt-3 space-y-3">
            {met.map(({ key, condition, label }) => (
              <div
                key={key}
                className="flex items-start gap-2 text-[12px] text-[#354052]"
              >
                <CheckCircle2
                  size={15}
                  className="mt-0.5 shrink-0 text-[#139155]"
                />
                <span>
                  {label || conditionLabel(key)} (
                  {conditionProgress(key, condition)})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function RequirementBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-[13px] border border-[#e0e5ef] bg-[#f8f9fc] px-4 py-3">
      <p className="text-[10px] font-semibold uppercase leading-4 text-[#697487]">
        {label}
      </p>
      <p className="mt-1 break-words text-[13px] font-semibold leading-5 text-[#172033]">
        {value}
      </p>
    </div>
  );
}

/**
 * Value shown in the timeline/table. Zero-required downlines return "—".
 * Non-downline keys (steps, direct_cv, tenure) keep the original formatting.
 */
function getValue(
  rank: DistributorRank,
  key: string,
  ranks: DistributorRank[],
) {
  const condition = (
    rank.conditions as Record<string, RankCondition | undefined> | undefined
  )?.[key];
  if (!condition) return "—";
  if (isDownline(key)) {
    if (number(condition.required) === 0) return "—";
    return conditionDetail(key, condition, ranks) || "—";
  }
  return `${fmt(condition.required)}${
    key === "direct_cv" ? " CV" : key === "tenure" ? " months" : ""
  }`;
}

/**
 * Combined downline text. Skips zero-required downlines so you never see
 * "0 downlines with X AND 0 downlines with Y". Returns "—" if none remain.
 */
function combinedDownlines(rank: DistributorRank, ranks: DistributorRank[]) {
  const values = ["downlines_one_below", "downlines_two_below"]
    .map((k) => {
      const condition = (
        rank.conditions as Record<string, RankCondition | undefined> | undefined
      )?.[k];
      if (!condition) return "";
      if (number(condition.required) === 0) return "";
      return conditionDetail(k, condition, ranks) || "";
    })
    .filter((v) => v !== "");
  return values.length ? values.join(" AND ") : "—";
}

function RankTimeline({ model }: { model: RankModel }) {
  const { ranks, nextName, currentName, currentNo } = model;
  return (
    <section className="rounded-[17px] border border-[#e0e5ef] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e9ebf1] pb-5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#4053aa]">
            Rank progression
          </p>
          <h2 className="mt-1 text-[18px] font-bold text-[#172033]">
            Ranks chart
          </h2>
          <p className="mt-1 text-[12px] text-[#697487]">
            Requirements for each rank, based on the API
          </p>
        </div>
        <span className="rounded-full bg-[#f0f1f5] px-3 py-1.5 text-[12px] font-semibold text-[#172033]">
          Current rank: {currentName}
        </span>
      </div>
      {!ranks.length ? (
        <p className="pt-5 text-[13px] text-[#697487]">
          No rank definitions available.
        </p>
      ) : (
        <div className="mt-6">
          {ranks.map((rank, index) => {
            const status = rankStatus(rank, model);
            const achieved = status.achieved;
            const isNext = nextName !== null && sameName(rank.name, nextName);
            const isCurrent =
              currentNo !== null && number(rank.rank_no) === currentNo;
            const downlines = combinedDownlines(rank, ranks);
            const extraConditions = conditionsOf(rank).filter(
              ({ key }) =>
                ![
                  "steps",
                  "direct_cv",
                  "downlines_one_below",
                  "downlines_two_below",
                  "tenure",
                ].includes(key),
            );
            const previous = index ? ranks[index - 1] : null;
            return (
              <div
                key={rank.rank_no}
                className="relative flex gap-4 pb-8 last:pb-0"
              >
                <div className="relative flex w-7 shrink-0 justify-center">
                  {index < ranks.length - 1 && (
                    <div
                      className={`absolute bottom-[-6px] top-4 w-[2px] ${
                        achieved ? "bg-[#15945a]" : "bg-[#e1e5ed]"
                      }`}
                    />
                  )}
                  <span
                    className={`relative z-10 mt-[1px] flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                      achieved
                        ? "border-[#4353aa] bg-[#4353aa] text-white"
                        : isNext
                          ? "border-[#4353aa] bg-white"
                          : "border-[#d3d9e3] bg-white"
                    }`}
                  >
                    {achieved && <Check size={13} strokeWidth={3} />}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[16px] font-bold text-[#172033]">
                      {rank.name}
                    </h3>
                    <Chip met={status.met} text={status.text} />
                    {isNext && (
                      <span className="rounded-full bg-[#faebdb] px-2.5 py-1 text-[11px] font-semibold text-[#9d7650]">
                        Next
                      </span>
                    )}
                    {isCurrent && (
                      <span className="rounded-full bg-[#eff0fa] px-2.5 py-1 text-[11px] font-semibold text-[#4353aa]">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[12px] text-[#697487]">
                    {previous
                      ? `Previous rank: ${previous.name}`
                      : "Starting rank"}
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
                    <div className="lg:col-span-2">
                      <RequirementBox
                        label="Steps"
                        value={getValue(rank, "steps", ranks)}
                      />
                    </div>
                    <div className="lg:col-span-2">
                      <RequirementBox
                        label="Direct CV*"
                        value={getValue(rank, "direct_cv", ranks)}
                      />
                    </div>
                    {downlines !== "—" && (
                      <div className="lg:col-span-4">
                        <RequirementBox
                          label="Downlines (unilevel structure)"
                          value={downlines}
                        />
                      </div>
                    )}
                    <div className="lg:col-span-4">
                      <RequirementBox
                        label="Consecutive months"
                        value={getValue(rank, "tenure", ranks)}
                      />
                    </div>
                  </div>
                  {extraConditions.length > 0 && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {extraConditions.map(({ key, condition }) => (
                        <RequirementBox
                          key={key}
                          label={conditionLabel(key)}
                          value={conditionDetail(key, condition, ranks)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-6 border-t border-[#e9ebf1] pt-4 text-[11px] leading-5 text-[#697487]">
        *Direct CV and other requirements are shown exactly as returned by your
        distributor statistics API. The sales-month dates are also loaded from
        the backend; rank eligibility is determined by the backend.
      </p>
    </section>
  );
}

function RankTable({ model }: { model: RankModel }) {
  const { ranks } = model;
  return (
    <section className="overflow-hidden rounded-[17px] border border-[#e0e5ef] bg-white">
      <div className="border-b border-[#e9ebf1] p-5 sm:p-6">
        <h2 className="text-[18px] font-bold text-[#172033]">
          Rank requirements table
        </h2>
        <p className="mt-1 text-[12px] text-[#697487]">
          Scroll horizontally on smaller screens
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[850px] text-left text-[12px]">
          <thead className="bg-[#f7f8fb] text-[#677184]">
            <tr>
              {[
                "Rank",
                "Status",
                "Steps",
                "Direct CV",
                "Downlines",
                "Consecutive months",
              ].map((h) => (
                <th
                  key={h}
                  className="border-b border-[#e9ebf1] px-4 py-3 font-semibold"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranks.map((r) => (
              <tr
                key={r.rank_no}
                className="border-b border-[#edf0f5] last:border-0"
              >
                <td className="px-4 py-4 font-semibold text-[#172033]">
                  {r.name}
                </td>
                <td className="px-4 py-4">
                  <Chip
                    met={rankStatus(r, model).met}
                    text={rankStatus(r, model).text}
                  />
                </td>
                <td className="px-4 py-4">{getValue(r, "steps", ranks)}</td>
                <td className="px-4 py-4">{getValue(r, "direct_cv", ranks)}</td>
                <td className="max-w-[330px] px-4 py-4">
                  {combinedDownlines(r, ranks)}
                </td>
                <td className="px-4 py-4">{getValue(r, "tenure", ranks)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function OverviewStats({ data }: { data: DistributorStatsData }) {
  const stats = [
    { icon: ShoppingBag, label: "Total orders", value: fmt(data.total_orders) },
    {
      icon: IndianRupee,
      label: "Total MRP",
      value: money(data.total_amount_mrp),
    },
    { icon: Wallet, label: "Total savings", value: money(data.total_savings) },
    { icon: Layers, label: "Total CV", value: fmt(data.total_cv) },
    {
      icon: Coins,
      label: "Coins redeemed",
      value: fmt(data.total_coins_redeemed),
    },
  ];
  return (
    <section className="rounded-[17px] border border-[#e0e5ef] bg-white p-5 sm:p-6">
      <h2 className="text-[17px] font-bold text-[#172033]">
        Distributor overview
      </h2>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {stats.map(({ icon: Icon, label, value }) => (
          <div
            key={label}
            className="min-w-0 rounded-xl border border-[#e0e5ef] bg-[#f8f9fc] p-3"
          >
            <Icon size={17} className="text-[#4353aa]" />
            <p className="mt-2 text-[11px] text-[#697487]">{label}</p>
            <p className="mt-1 break-words text-[15px] font-bold text-[#172033]">
              {value}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function TrackingDashboard({ variant = "cv" }: Props) {
  const {
    data: response,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetDistributorStatsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [view, setView] = useState<"visual" | "table">("visual");
  const [showOverview] = useState(false);
  const [isRankTableOpen, setIsRankTableOpen] = useState(false);
  const data = response?.data;
  const progress = data?.rank_progress;
  if (isLoading)
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-[#e0e5ef] bg-white">
        <Loding />
      </div>
    );
  if (isError || response?.success === false || !data || !progress)
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-[#e0e5ef] bg-white p-6 text-center">
        <AlertCircle size={32} className="text-[#c94a47]" />
        <h2 className="mt-3 text-[17px] font-bold text-[#172033]">
          Unable to load rank dashboard
        </h2>
        <p className="mt-1 text-[12px] text-[#697487]">
          Please check your connection and try again.
        </p>
        <button
          onClick={() => void refetch()}
          className="mt-4 rounded-lg bg-[#4353aa] px-4 py-2 text-[12px] font-semibold text-white"
        >
          Retry
        </button>
      </div>
    );
  const salesMonth = getSalesMonthWindow(progress, data);
  const model = getRankModel(data, progress);
  return (
    <div
      className="w-full min-w-0 space-y-6 bg-[#f7f8fd] p-3 text-[#172033] sm:p-5 lg:p-7"
      style={{ fontFamily: "Lato, Arial, sans-serif" }}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight sm:text-[29px]">
            Rank Advancement
          </h1>
          <p className="mt-1 text-[13px] text-[#697487]">
            Track your progress towards your next rank
            {variant === "commission" ? " and commission eligibility" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-[#e0e5ef] bg-white px-3 py-2.5 text-[12px] text-[#354052]">
            <CalendarDays size={16} className="text-[#697487]" />
            Sales month: {salesMonth?.label ?? "Unavailable"}
          </div>
          <button
            type="button"
            disabled={isFetching}
            onClick={() => void refetch()}
            aria-label="Refresh rank statistics"
            title="Refresh stats"
            className="flex h-[40px] w-[40px] items-center justify-center rounded-xl border border-[#e0e5ef] bg-white text-[#4353aa] disabled:opacity-50"
          >
            <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3">
        <AccountCard data={data} progress={progress} model={model} />
        <NextProgressCard model={model} />
        <CalendarCard period={salesMonth} onPeriodEnd={() => void refetch()} />
      </div>
      <div className="flex items-start gap-3 rounded-xl border border-[#dfe5f8] bg-[#eef1fb] px-4 py-4 text-[12px] leading-5 text-[#3c465a]">
        <Info size={18} className="mt-0.5 shrink-0 text-[#4353aa]" />
        <p>
          Rank requirements and progress are loaded from the distributor API.
          The countdown follows the rank sales month provided by the API, not
          the standard calendar month. The countdown uses IST.
        </p>
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.9fr)]">
        <RequirementsCard model={model} />
        <ActionCard model={model} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-full bg-[#e9ebf2] p-1"
          role="group"
          aria-label="Rank view"
        >
          <button
            type="button"
            aria-pressed={view === "visual"}
            onClick={() => setView("visual")}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-[12px] font-semibold transition ${
              view === "visual"
                ? "bg-white text-[#4053aa] shadow-sm"
                : "text-[#697487]"
            }`}
          >
            <LayoutGrid size={15} />
            Visual view
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {view === "table" && (
            <button
              type="button"
              onClick={() => setIsRankTableOpen((open) => !open)}
              aria-expanded={isRankTableOpen}
              aria-controls="rank-requirements-table-panel"
              title={
                isRankTableOpen
                  ? "Hide rank requirements table"
                  : "View rank requirements table"
              }
              className="inline-flex min-h-[36px] items-center gap-2 rounded-xl border border-[#dce3f1] bg-white px-3 text-[12px] font-semibold text-[#4053aa] transition hover:border-[#b9c7e8] hover:bg-[#f0f3ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4053aa]/30"
            >
              <Info size={16} />
              {isRankTableOpen ? "Hide information" : "Information"}
              <ChevronDown
                size={14}
                className={`transition-transform ${
                  isRankTableOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
        </div>
      </div>
      {view === "visual" ? (
        <RankTimeline model={model} />
      ) : (
        <div id="rank-requirements-table-panel">
          {isRankTableOpen ? (
            <RankTable model={model} />
          ) : (
            <div className="flex min-h-[105px] flex-col items-center justify-center gap-2 rounded-[17px] border border-dashed border-[#dfe5f0] bg-white px-5 py-6 text-center">
              <Info size={18} className="text-[#4053aa]" />
              <p className="text-[12px] font-medium text-[#697487]">
                Click Information above to view the rank requirements table.
              </p>
            </div>
          )}
        </div>
      )}
      {showOverview && <OverviewStats data={data} />}
      {isFetching && (
        <p className="flex items-center justify-end gap-2 text-[11px] text-[#697487]">
          <Loader2 size={13} className="animate-spin" />
          Refreshing distributor stats…
        </p>
      )}
    </div>
  );
}
