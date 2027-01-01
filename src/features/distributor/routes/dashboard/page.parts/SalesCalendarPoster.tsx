"use client";

import { useEffect, useState } from "react";
import type { SalesCalendar } from "@/features/distributor/routes/dashboard/page.parts/support";

const YEAR = 2027;
const DAY = 86_400_000;
const WEEK_1_START = Date.UTC(2027, 0, 2); // Saturday, 02 Jan 2027
const WEEKS_PER_MONTH = [4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 5];
const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// Week 0 = last week of 2026, negative numbers go further back.
const weekStart = (weekNo: number) => WEEK_1_START + (weekNo - 1) * 7 * DAY;

function formatDate(time: number, withYear = false) {
  const date = new Date(time);
  const text = `${String(date.getUTCDate()).padStart(2, "0")} ${MONTH_NAMES[date.getUTCMonth()]}`;
  return withYear ? `${text} ${date.getUTCFullYear()}` : text;
}

function buildMonths() {
  let nextWeek = 1;

  return WEEKS_PER_MONTH.map((count, index) => {
    const first = nextWeek;
    nextWeek += count;

    const weeks = Array.from({ length: count }, (_, i) => {
      const weekNo = first + i;
      const start = weekStart(weekNo);
      const payout = start + 42 * DAY;

      return {
        weekNo,
        start: formatDate(start),
        end: formatDate(start + 6 * DAY),
        payout: formatDate(payout, new Date(payout).getUTCFullYear() !== YEAR),
      };
    });

    // Rank basis = sales from the previous sales month.
    // Month 1 uses weeks 48-52 of 2026.
    const prevCount = index === 0 ? 5 : WEEKS_PER_MONTH[index - 1];
    const basisFirst = first - prevCount;
    const basisStart = weekStart(basisFirst);
    const basisEnd = weekStart(first) - DAY;

    return {
      monthNo: index + 1,
      weeks,
      basisWeeks:
        index === 0 ? "Week 48–52" : `Week ${basisFirst}–${first - 1}`,
      basisDates:
        index === 0
          ? `${formatDate(basisStart, true)} to ${formatDate(basisEnd, true)}`
          : `${formatDate(basisStart)} to ${formatDate(basisEnd)}`,
    };
  });
}

const MONTHS = buildMonths();

function getCurrentWeek() {
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const weekNo = Math.floor((today - WEEK_1_START) / (7 * DAY)) + 1;
  return weekNo >= 1 && weekNo <= 52 ? weekNo : null;
}

function CalendarTable({
  months,
  selectedWeek,
  currentWeek,
  onSelectWeek,
}: {
  months: typeof MONTHS;
  selectedWeek: number;
  currentWeek: number | null;
  onSelectWeek: (weekNo: number) => void;
}) {
  const headClass = "border border-white/40 px-1 py-1.5";

  return (
    <div className="min-w-0 overflow-x-auto rounded-lg border border-[#cfdbea] bg-white">
      <table className="w-full min-w-[440px] border-collapse text-center text-[11px] text-[#14284b]">
        <thead>
          <tr className="bg-[#0b2a6b] text-[9px] font-extrabold uppercase text-white">
            <th className={`${headClass} bg-[#ffc928] text-[#0b2a6b]`}>
              Sales<br />Month
            </th>
            <th className={headClass}>Week</th>
            <th className={headClass}>Start<br />Date</th>
            <th className={headClass}>End<br />Date</th>
            <th className={`${headClass} bg-[#ffc928] text-[#0b2a6b]`}>
              IDK<br />Payout
            </th>
            <th className={headClass}>Rank Basis</th>
          </tr>
        </thead>

        {months.map((month) => (
          <tbody key={month.monthNo} className="border-t-4 border-[#0b2a6b]">
            {month.weeks.map((week, i) => {
              const selected = week.weekNo === selectedWeek;
              const current = week.weekNo === currentWeek;

              return (
                <tr
                  key={week.weekNo}
                  className={selected ? "bg-[#dbe9ff]" : "even:bg-[#f3f7fd]"}
                >
                  {i === 0 && (
                    <th
                      rowSpan={month.weeks.length}
                      className={`w-10 text-[22px] font-black ${month.monthNo % 2
                          ? "bg-[#ffc928] text-[#0b2a6b]"
                          : "bg-[#0b3a94] text-white"
                        }`}
                    >
                      {month.monthNo}
                    </th>
                  )}
                  <td className="border border-[#e0e8f1] bg-[#fff3c4] p-0.5">
                    <button
                      type="button"
                      onClick={() => onSelectWeek(week.weekNo)}
                      aria-pressed={selected}
                      aria-current={current ? "date" : undefined}
                      aria-label={`Select week ${week.weekNo}`}
                      className={`h-6 w-7 rounded font-extrabold ${selected
                          ? "bg-[#0b3a94] text-white"
                          : "hover:bg-[#ffc928]"
                        } ${current ? "ring-2 ring-[#d09e36]" : ""}`}
                    >
                      {week.weekNo}
                    </button>
                  </td>
                  <td className="whitespace-nowrap border border-[#e0e8f1] px-1">
                    {week.start}
                  </td>
                  <td className="whitespace-nowrap border border-[#e0e8f1] px-1">
                    {week.end}
                  </td>
                  <td className="whitespace-nowrap border border-[#e0e8f1] bg-[#fff3c4] px-1 font-bold">
                    {week.payout}
                  </td>
                  {i === 0 && (
                    <td
                      rowSpan={month.weeks.length}
                      className="border border-[#e0e8f1] bg-[#eef4fd] px-1"
                    >
                      <div className="text-[9px] font-extrabold uppercase text-[#0b3a94]">
                        Sales from
                      </div>
                      <div className="text-[13px] font-black">
                        {month.basisWeeks}
                      </div>
                      <div className="text-[9px] text-[#53637d]">
                        {month.basisDates}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}

export function SalesCalendarPoster({
  selectedWeek,
  onSelectWeek,
  children,
}: {
  /** Not used: the 2027 calendar is fixed in this file. */
  calendar?: SalesCalendar;
  selectedWeek: number;
  onSelectWeek: (weekNo: number) => void;
  children?: React.ReactNode;
}) {
  // Set after mount so server and client render the same HTML.
  const [currentWeek, setCurrentWeek] = useState<number | null>(null);
  useEffect(() => setCurrentWeek(getCurrentWeek()), []);

  return (
    <section className="relative isolate mt-3 overflow-hidden rounded-[16px] border border-[#d7e0eb] bg-gradient-to-br from-[#06205c] via-[#0b3a94] to-[#06205c] p-3 shadow-[0_3px_14px_rgba(16,42,85,.12)] sm:p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full border-[12px] border-[#ffc928]/30"
      />

      <div className="relative mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 rounded-md border border-[#e9d8a0] bg-[#fff2c7] px-2 py-1">
          <span className="text-[9px] font-black leading-[1.05] tracking-tight text-[#164286]">
            INDIE
            <br />
            KONNECT
          </span>
        </div>
        {currentWeek && (
          <span className="inline-flex items-center gap-2 rounded-full border border-[#d7e2ee] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#34547f]">
            <span className="h-2 w-2 rounded-full bg-[#d09e36]" />
            Current week {currentWeek}
          </span>
        )}
      </div>

      {children && (
        <div className="relative mb-4 rounded-[12px] border border-[#dce5ef] bg-white/95 p-3 sm:p-4">
          {children}
        </div>
      )}

      <div className="relative mb-3 text-center">
        <h2 className="text-[19px] font-black uppercase italic leading-tight text-white sm:text-[23px]">
          Sales Month
        </h2>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="text-[24px] font-black uppercase italic text-[#ffc928] sm:text-[30px]">
            Calendar
          </span>
          <span className="rounded-lg bg-[#ffc928] px-3 py-0.5 text-[18px] font-black text-[#0b2a6b] sm:text-[22px]">
            {YEAR}
          </span>
        </div>
        <p className="mt-1 text-[10px] leading-4 text-white/80">
          Click a week number to select it for CV performance search
        </p>
      </div>

      <div className="relative grid min-w-0 grid-cols-1 items-start gap-2 xl:grid-cols-2">
        {[MONTHS.slice(0, 6), MONTHS.slice(6)].map((months) => (
          <CalendarTable
            key={months[0].monthNo}
            months={months}
            selectedWeek={selectedWeek}
            currentWeek={currentWeek}
            onSelectWeek={onSelectWeek}
          />
        ))}
      </div>

      <div className="relative mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/90 px-2.5 py-2 text-[9px] leading-4 text-[#66758b] sm:text-[10px]">
        <span>Sales Month Calendar {YEAR}</span>
        <span className="font-bold text-[#284e85]">www.indiekonnect.com</span>
      </div>
    </section>
  );
}
