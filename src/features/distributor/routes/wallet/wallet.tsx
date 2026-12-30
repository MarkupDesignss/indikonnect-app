"use client";

import { getDistributorDomain } from "@/lib/appConfig";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Coins,
  HandCoins,
  Loader2,
  RefreshCw,
  Search,
  ReceiptText,
  History,
  ShieldCheck,
} from "lucide-react";
import { toast } from "react-hot-toast";

import {
  useGetUserDashboardQuery,
  useRedeemCoinsMutation,
} from "@/lib/redux/api/distributor/userDashboardApi";

import {
  BLACK_BUTTON,
  CoinTile,
  CoinType,
  DATE_FILTER_OPTIONS,
  DateFilter,
  PAGE_SIZES,
  PANEL,
  WalletApiResponse,
  WalletPayload,
  WalletTab,
  friendly,
  getErrorMessage,
  isWithinDateFilter,
  numberOf,
} from "@/features/distributor/routes/wallet/wallet.parts/support";

import { RedeemModal } from "@/features/distributor/routes/wallet/wallet.parts/RedeemModal";

type LedgerEntry = {
  id: string | number;
  date?: string | null;
  date_ist?: string | null;
  description?: string;
  activity_label?: string;
  category?: string;
  tx_type?: string;
  point_type?: string;
  cash_group?: string | null;
  direction?: string;
  cv_leg?: string | null;
  signed_amount?: number | null;
  signed_cash_inr?: number | null;
  signed_green_coin?: number | null;
  signed_yellow_coin?: number | null;
  signed_blue_coin?: number | null;
  signed_cv?: number | null;
  amount_inr?: number | null;
  net_amount_inr?: number | null;
  tds_amount_inr?: number | null;
  is_tds_applicable?: boolean;
  status?: string;
  remark?: string;
  order_id?: string | null;
  related_member?: string | number | null;
  redemption_link?: { cash_inr: number; basis: string } | null;
};

type Asset = "all" | "cash" | "green" | "yellow" | "blue" | "cv";
type HistoryData = {
  pagination?: { next_after_id?: number | null };
  transactions?: LedgerEntry[];
  withdrawals?: LedgerEntry[];
  matching_bonus?: { rows?: LedgerEntry[] };
};

const decimal = (value: unknown) => {
  if (value == null || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

function istDate(row: LedgerEntry) {
  if (row.date_ist) return row.date_ist;
  if (!row.date) return "";
  // The SDK sends unzoned times in UTC+8. Convert once, independent of browser TZ.
  const raw = row.date.replace(" ", "T");
  const ms = Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(raw) ? raw : raw + "+08:00");
  return Number.isFinite(ms)
    ? new Date(ms + 330 * 60000).toISOString().slice(0, 19).replace("T", " ")
    : "";
}

function displayDate(ist: string) {
  return ist ? ist.slice(0, 10).split("-").reverse().join("/") + " · " + ist.slice(11, 16) : "—";
}

function activityName(r: LedgerEntry) {
  switch (r.description || r.remark) {
    case "comm_green": return "Green Coin Commission";
    case "comm_yellow": return "Yellow Coin Commission";
    case "comm_blue": return "Blue Coin Commission";
    case "comm_green_redeem": return r.point_type === "cash_bal" ? "Green Redemption Cash Credit" : "Green Coin Redemption";
    case "comm_pairing": return r.point_type === "cash_bal" ? "Pairing Commission" : "Pairing Coin Adjustment";
    case "comm_retail": return "Retail Profit";
    case "wd_partner_payout": return "Weekly Commission Payout";
    case "adj_deduct": return "Adjustment Deduction";
    case "cr_in": return "Coin Redemption Cash Credit";
    case "pv_mp": return (r.signed_cv ?? 0) < 0 ? "CV Deduction" : "CV Credit";
    case "pv_refund": return "CV Refund";
    case "import_brought_forward": return "Opening Balance";
    default: return r.tx_type === "cr" ? "Coin Redemption" :
      r.activity_label || friendly(r.remark || r.description || r.category || "Other");
  }
}

function historyRows(data: HistoryData, tab: WalletTab) {
  const transactions = data.transactions ?? [];
  const byId = new Map(transactions.map(t => [String(t.id), t]));
  const payout = tab === "withdrawals";
  const bonus = tab === "matchingBonus";
  const source = payout ? data.withdrawals ?? [] : bonus ?
    data.matching_bonus?.rows ?? transactions.filter(t => t.cash_group === "matching") : transactions;

  return source.map(row => {
    const tx = byId.get(String(row.id));
    const r = bonus && tx ? { ...row, ...tx } : row;
    const date = istDate(tx || row) || istDate(row);
    const label = payout ? activityName({ ...row, description: row.remark || "wd_partner_payout" }) : activityName(r);
    const magnitude = decimal(row.amount_inr);
    const fallback = magnitude == null ? null : (payout || r.direction === "debit" ? -magnitude : magnitude);
    const cash = decimal(tx?.signed_cash_inr ?? r.signed_cash_inr) ?? (bonus || payout ? fallback : null);
    const taxable = !payout && (r.tx_type === "comm" || (bonus && !r.tx_type)) &&
      r.is_tds_applicable !== false && cash != null && cash > 0;
    const leg = r.cv_leg || (r.point_type === "pv1_bal" ? "left" : r.point_type === "pv2_bal" ? "right" : "");
    return {
      id: row.id, date, label, cash,
      green: decimal(r.signed_green_coin), yellow: decimal(r.signed_yellow_coin),
      blue: decimal(r.signed_blue_coin), cv: decimal(r.signed_cv),
      leg: leg === "left" ? "Left" : leg === "right" ? "Right" : "",
      net: taxable ? decimal(r.net_amount_inr) : null,
      tax: taxable ? decimal(r.tds_amount_inr) : null,
      status: row.status || "Unconfirmed", related: r.related_member,
      reference: r.order_id, reason: r.description || r.remark,
      link: !payout && r.point_type !== "cash_bal" ? r.redemption_link : null,
    };
  });
}

type HistoryRow = ReturnType<typeof historyRows>[number];
const currency = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

function movement(value: number | null, cash = false) {
  if (value == null) return null;
  const magnitude = Math.abs(value);
  return (
    <span className={value < 0 ? "text-red-600" : value > 0 ? "text-emerald-700" : "text-slate-600"}>
      {value < 0 ? "−" : value > 0 ? "+" : ""}
      {cash ? currency(magnitude) : magnitude.toLocaleString("en-IN", { maximumFractionDigits: 4 })}
    </span>
  );
}

function HistoryTable({ entries, tab }: { entries: HistoryRow[]; tab: WalletTab }) {
  const payout = tab === "withdrawals";
  const bonus = tab === "matchingBonus";
  const headings = payout
    ? ["Date (IST)", "Withdrawal ID", "Wallet Debit", "Bank Status", "Remark"]
    : ["Date (IST)", "Activity", "Wallet Change", "Est. Net",
       ...(bonus ? ["Related BA"] : ["Green", "Yellow", "Blue", "CV"])];
  return (
    <div className="overflow-x-auto">
      <table className="block w-full text-left text-xs text-[#193052] lg:table">
        <thead className="hidden bg-[#F7F9FC] text-[10px] uppercase tracking-wide text-[#65758B] lg:table-header-group">
          <tr>{headings.map(h => <th key={h} className="whitespace-nowrap px-3 py-3.5">{h}</th>)}</tr>
        </thead>
        <tbody className="block space-y-3 lg:table-row-group lg:space-y-0">
          {entries.map(r => {
            const activity = (
              <div>
                <span>{r.label}</span>
                {r.link && decimal(r.link.cash_inr) != null && (
                  <small className="mt-1 block font-normal text-slate-500">
                    {r.link.basis === "inferred_same_time" ? "Possible link" : "Linked credit"} · {currency(Number(r.link.cash_inr))}
                  </small>
                )}
              </div>
            );
            const net = r.net == null && r.tax == null ? null : (
              <div className="whitespace-nowrap">
                {r.net == null ? "—" : currency(r.net)}
                {r.tax != null && <small className="block font-normal text-slate-500">Est. TDS {currency(r.tax)}</small>}
              </div>
            );
            const cells = payout
              ? [displayDate(r.date), "#"+r.id, movement(r.cash,true),
                <span key="status" className="rounded-md bg-slate-100 px-2 py-1">{friendly(r.status)}</span>,r.label]
              : [displayDate(r.date), activity, movement(r.cash,true), net,
                ...(bonus ? [r.related] : [movement(r.green),movement(r.yellow),movement(r.blue),
                  r.cv == null ? null : <span key="cv" className="whitespace-nowrap">{movement(r.cv)} {r.leg}</span>])];
            return (
              <tr key={r.id} className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 p-3 lg:table-row lg:border-x-0 lg:border-t-0 lg:hover:bg-slate-50">
                {cells.map((cell,i) => (
                  <td key={headings[i]} className={`min-w-0 break-words font-semibold tabular-nums lg:table-cell lg:px-3 lg:py-4 ${cell == null ? "hidden" : ""}`}>
                    <span className="mb-1 block text-[10px] font-medium uppercase text-slate-500 lg:hidden">{headings[i]}</span>
                    {cell ?? <span className="font-normal text-slate-400">—</span>}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function WalletPage() {
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [wallet, setWallet] = useState<WalletPayload | null>(null);

  const [history, setHistory] = useState<HistoryData>({});
  const [asset, setAsset] = useState<Asset>("all");
  const cursor = history.pagination?.next_after_id;

  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [redeemOpen, setRedeemOpen] = useState(false);

  const [tab, setTab] = useState<WalletTab>("transactions");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const requestId = useRef(0);

  const dashboard = useGetUserDashboardQuery(undefined, {
    skip: !authorized,
  });

  const [redeemCoins, { isLoading: redeeming }] =
    useRedeemCoinsMutation();

  /* =========================================================
     AUTHENTICATION
  ========================================================= */

  useEffect(() => {
    setMounted(true);

    const distributorToken = localStorage.getItem("distributor_token");
    const authToken = localStorage.getItem("auth_token");

    const userType = (localStorage.getItem("user_type") || "")
      .trim()
      .toLowerCase();

    const loggedIn = localStorage.getItem("is_logged_in");

    const ok =
      !!distributorToken ||
      (!!authToken && userType === "distributor") ||
      (userType === "distributor" && loggedIn === "true");

    if (!ok) {
      window.location.replace(
        `${getDistributorDomain()}/distributor/login/`
      );
      return;
    }

    setAuthorized(true);
  }, [router]);

  /* =========================================================
     FETCH WALLET
  ========================================================= */

  const fetchWallet = useCallback(async (silent = false, after?: number) => {
    const id = ++requestId.current;

    if (!silent) {
      setLoading(true);
    }

    setFetching(true);
    setFetchError(null);

    const token =
      localStorage.getItem("distributor_token") ||
      localStorage.getItem("auth_token");

    try {
      const res = await fetch(
        "https://www.indiekonnect.com/backend/api/distributor/wallet" + (after == null ? "" : "?after_id=" + after),
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            ...(token
              ? { Authorization: `Bearer ${token}` }
              : {}),
          },
          cache: "no-store",
          credentials: "same-origin",
        }
      );

      const payload = (await res.json()) as WalletApiResponse;

      if (!res.ok || payload.success === false || !payload.data) {
        throw new Error(
          payload.message || `Wallet request failed (${res.status})`
        );
      }

      if (id === requestId.current) {
        const next = payload.data as unknown as HistoryData;
        if (after != null && next.pagination?.next_after_id === after) {
          throw new Error("Unable to load the next page. Please refresh.");
        }
        setWallet(payload.data);
        setHistory(previous => {
          if (after == null) return next;
          const merge = (a: LedgerEntry[] = [], b: LedgerEntry[] = []) =>
            Array.from(new Map([...a, ...b].map(row => [String(row.id), row])).values());
          return {
            ...next,
            transactions: merge(previous.transactions, next.transactions),
            withdrawals: merge(previous.withdrawals, next.withdrawals),
            matching_bonus: previous.matching_bonus || next.matching_bonus
              ? { rows: merge(previous.matching_bonus?.rows, next.matching_bonus?.rows) }
              : undefined,
          };
        });
        if (after == null) setPage(1);
      }
    } catch (e) {
      if (id === requestId.current) {
        setFetchError(getErrorMessage(e));
      }
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setFetching(false);
      }
    }
  }, []);

  useEffect(() => {
    if (authorized) {
      void fetchWallet();
    }
  }, [authorized, fetchWallet]);

  const balances = wallet?.balances;

  const rows = useMemo(() => {
    const needle = search.trim().replace(/^#/, "").toLowerCase();
    return historyRows(history, tab).filter(r => {
      if (dateFilter !== "all" && (!r.date || !isWithinDateFilter(r.date, dateFilter))) return false;
      if (tab === "transactions" && asset !== "all" && r[asset] == null) return false;
      return !needle || [r.id, r.date, displayDate(r.date), r.label, r.cash, r.green, r.yellow,
        r.blue, r.cv, r.leg, r.reason, r.reference, r.related, r.tax, r.net,
        tab === "withdrawals" ? r.status : null,
        r.green != null ? "green" : "", r.yellow != null ? "yellow" : "", r.blue != null ? "blue" : ""
      ].some(v => String(v ?? "").toLowerCase().includes(needle));
    });
  }, [history, tab, dateFilter, search, asset]);

  const totalPages = Math.max(
    1,
    Math.ceil(rows.length / pageSize)
  );

  const currentPage = Math.min(page, totalPages);

  const displayRows = rows.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const startRow = rows.length
    ? (currentPage - 1) * pageSize + 1
    : 0;

  const endRow = Math.min(
    currentPage * pageSize,
    rows.length
  );

  /* =========================================================
     TAB CHANGE
  ========================================================= */

  const handleTabChange = (nextTab: WalletTab) => {
    setTab(nextTab);
    setAsset("all");
    setSearch("");
    setPage(1);
  };

  /* =========================================================
     REDEEM COINS
  ========================================================= */

  const handleRedeem = async (
    type: CoinType,
    amount: number
  ) => {
    if (
      !balances ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      amount > numberOf(balances[type])
    ) {
      toast.error("Insufficient coins or invalid quantity.");
      return;
    }

    try {
      const response = await redeemCoins({
        coins_to_redeem: amount,
        point_type: type,
      }).unwrap();

      if (
        response.success === false ||
        response.status === false
      ) {
        throw new Error(
          response.message || "Redemption failed"
        );
      }

      toast.success(
        response.message || "Coins redeemed successfully"
      );

      setRedeemOpen(false);

      await Promise.all([
        fetchWallet(true),
        dashboard.refetch(),
      ]);
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };

  /* =========================================================
     AUTH LOADING
  ========================================================= */

  if (!mounted || !authorized) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F8F9FB]">
        <Loader2
          className="animate-spin text-[#6B7789]"
          size={28}
        />
      </div>
    );
  }

  /* =========================================================
     UI
  ========================================================= */

  return (
    <div
      className="flex min-h-dvh w-full min-w-0 flex-col overflow-x-hidden bg-white"
      style={{
        fontFamily: "'Lato', Arial, sans-serif",
      }}
    >
      <div className="relative flex min-w-0 flex-1 items-stretch">

        <main className="min-w-0 w-full flex-1 overflow-x-hidden bg-[#F4F7FB] px-2.5 py-3.5 sm:px-5 sm:py-6 lg:px-8 lg:py-8">

          <div className="mx-auto w-full max-w-[1300px] min-w-0 space-y-4 pb-8 sm:space-y-6">

            {/* =================================================
                PAGE HEADER
            ================================================= */}

            <header className="relative isolate flex min-w-0 flex-col gap-4 overflow-hidden rounded-[18px] bg-gradient-to-br from-[#0C1735] via-[#173464] to-[#285499] p-4 text-white shadow-[0_20px_48px_-26px_rgba(16,44,98,0.62)] sm:rounded-[24px] sm:flex-row sm:items-center sm:justify-between sm:p-7 lg:p-8">

              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border-[42px] border-white/[0.05]"
              />

              <div className="relative min-w-0">
                <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-blue-100/80 sm:text-[10px]">
                  Distributor / Wallet
                </p>

                <h1 className="mt-1.5 text-[24px] font-extrabold tracking-[-.04em] text-white sm:mt-2 sm:text-[34px]">
                  My Wallet
                </h1>

                <p className="mt-1.5 max-w-lg text-[11px] leading-5 text-blue-100/85 sm:mt-2 sm:text-[13px]">
                  Track balances, coin activity and withdrawal records.
                </p>
              </div>

              <button
                type="button"
                disabled={fetching}
                onClick={() => void fetchWallet(true)}
                className="relative inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-2 rounded-[11px] border border-white/25 bg-white/15 px-4 text-[12px] font-bold text-white backdrop-blur transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:opacity-60 sm:min-h-11 sm:w-auto"
              >
                <RefreshCw
                  size={14}
                  className={fetching ? "animate-spin" : ""}
                />
                Refresh
              </button>

            </header>

            {/* =================================================
                FETCH ERROR
            ================================================= */}

            {fetchError && (
              <div
                role="alert"
                className="flex min-w-0 flex-col items-start justify-between gap-3 rounded-[11px] border border-[#F3D7D5] bg-[#FFF6F6] p-3 text-[12px] text-[#B44444] sm:flex-row sm:items-center"
              >
                <span className="flex min-w-0 items-start gap-2 break-words">
                  <AlertCircle
                    size={16}
                    className="mt-0.5 shrink-0"
                  />
                  {fetchError}
                </span>

                <button
                  type="button"
                  onClick={() => void fetchWallet()}
                  className="shrink-0 font-bold underline"
                >
                  Try again
                </button>
              </div>
            )}

            {/* =================================================
                COIN BALANCES
            ================================================= */}

            <section className={`${PANEL} min-w-0 p-3.5 sm:p-6`}>

              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">

                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F0F3F8] text-[#63768F]">
                    <Coins size={17} />
                  </div>

                  <div className="min-w-0">
                    <h2 className="text-[16px] font-extrabold tracking-tight text-[#132747] sm:text-[17px]">
                      My Coins
                    </h2>

                    <p className="mt-0.5 text-[10px] leading-4 text-[#77869A] sm:text-[12px] sm:leading-5">
                      Current redeemable and settlement coin balances
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setRedeemOpen(true)}
                  disabled={!balances}
                  className={`${BLACK_BUTTON} w-full justify-center sm:w-auto`}
                >
                  <HandCoins size={15} />
                  Redeem Coin
                  <ArrowRight size={13} />
                </button>

              </div>

              {/* Coin Tiles */}

              <div className="mt-4 grid min-w-0 grid-cols-1 gap-2 min-[420px]:grid-cols-3 sm:mt-5 sm:gap-4">

                <div className="min-w-0">
                  <CoinTile
                    label="Yellow Coin"
                    balance={balances?.yellow_bal}
                    color="#F4B51E"
                  />
                </div>

                <div className="min-w-0">
                  <CoinTile
                    label="Green Coin"
                    balance={balances?.green_bal}
                    color="#16B65E"
                  />
                </div>

                <div className="min-w-0">
                  <CoinTile
                    label="Blue Coin"
                    balance={balances?.blue_bal}
                    color="#2377E8"
                  />
                </div>

              </div>

              <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-4 text-[#8993A3]">
                <ShieldCheck
                  size={13}
                  className="mt-0.5 shrink-0"
                />
                Only Yellow and Blue coins can be redeemed
              </p>

            </section>

            {/* =================================================
                WALLET ACTIVITY
            ================================================= */}

            <section className={`${PANEL} min-w-0 overflow-hidden`}>

              {/* Activity Header */}

              <div className="flex min-w-0 flex-col gap-3 border-b border-[#EBEEF3] px-3.5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">

                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F0F3F8] text-[#627890]">
                    <ReceiptText size={17} />
                  </div>

                  <div className="min-w-0">
                    <h2 className="text-[16px] font-extrabold tracking-tight text-[#132747] sm:text-[17px]">
                      Wallet Activity
                    </h2>

                    <p className="mt-0.5 text-[11px] leading-5 text-[#77869A] sm:text-[12px]">
                      Transaction and withdrawal history
                    </p>
                  </div>
                </div>


                <span className="w-fit shrink-0 rounded-full border border-[#E6EAF0] bg-[#F8F9FB] px-2.5 py-1 text-[10px] font-bold text-[#7C8797]">
                  {rows.length} records
                </span>

              </div>

              {/* =================================================
                  TABS + FILTERS
              ================================================= */}

              <div className="flex min-w-0 flex-col gap-3 px-3.5 pt-4 sm:px-6 sm:pt-5">

                {/* Tabs */}

                <div
                  role="tablist"
                  aria-label="Wallet history"
                  className="grid w-full min-w-0 grid-cols-3 gap-1 overflow-hidden rounded-[12px] bg-[#F1F5FA] p-1 sm:w-fit sm:max-w-full sm:gap-1"
                >

                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "transactions"}
                    onClick={() => handleTabChange("transactions")}
                    className={`flex min-h-[42px] min-w-0 items-center justify-center rounded-[9px] px-1 py-2 text-center text-[9px] font-bold leading-tight transition-colors focus:outline-none focus-visible:outline-none focus-visible:ring-0 min-[420px]:text-[10px] sm:px-4 sm:text-[12px] ${tab === "transactions"
                        ? "bg-white text-[#0E1B3D] shadow-sm"
                        : "text-[#6C7D96] hover:bg-white/50 hover:text-[#0E1B3D]"
                      }`}
                  >
                    Transactions
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "withdrawals"}
                    onClick={() => handleTabChange("withdrawals")}
                    className={`flex min-h-[42px] min-w-0 items-center justify-center rounded-[9px] px-1 py-2 text-center text-[9px] font-bold leading-tight transition-colors focus:outline-none focus-visible:outline-none focus-visible:ring-0 min-[420px]:text-[10px] sm:px-4 sm:text-[12px] ${tab === "withdrawals"
                        ? "bg-white text-[#0E1B3D] shadow-sm"
                        : "text-[#6C7D96] hover:bg-white/50 hover:text-[#0E1B3D]"
                      }`}
                  >
                    Payouts
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "matchingBonus"}
                    onClick={() => handleTabChange("matchingBonus")}
                    className={`flex min-h-[42px] min-w-0 items-center justify-center rounded-[9px] px-1 py-2 text-center text-[9px] font-bold leading-tight transition-colors focus:outline-none focus-visible:outline-none focus-visible:ring-0 min-[420px]:text-[10px] sm:px-4 sm:text-[12px] ${tab === "matchingBonus"
                        ? "bg-white text-[#0E1B3D] shadow-sm"
                        : "text-[#6C7D96] hover:bg-white/50 hover:text-[#0E1B3D]"
                      }`}
                  >
                    Matching Bonus
                  </button>

                </div>

                {/* Search + Date Filter */}

                  <div className="grid min-w-0 grid-cols-1 gap-2 min-[480px]:grid-cols-[minmax(0,1fr)_132px] sm:flex sm:items-center sm:justify-end">

                    {/* Search */}

                    <div className="relative min-w-0 sm:w-[270px]">
                      <Search
                        size={15}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#98A3B2]"
                      />

                      <input
                        type="search"
                        aria-label="Search wallet activity"
                        value={search}
                        onChange={(e) => {
                          setSearch(e.target.value);
                          setPage(1);
                        }}
                        placeholder={tab === "matchingBonus" ? "Search matching bonus..." : `Search ${tab}...`}
                        className="h-10 w-full min-w-0 rounded-[11px] border border-[#DCE4EE] bg-[#F9FBFF] pl-10 pr-3 text-[12px] font-medium text-[#193052] outline-none placeholder:text-[#9BA9BA] transition focus:border-[#5B7FBB] focus:bg-white focus:ring-4 focus:ring-blue-500/10 sm:h-11 sm:rounded-[12px] sm:px-4 sm:pl-10 sm:text-[13px]"
                      />
                    </div>


                    {tab === "transactions" && (
                      <select aria-label="Filter by account" value={asset}
                        onChange={e => {setAsset(e.target.value as Asset); setPage(1);}}
                        className="h-10 rounded-xl border border-[#DCE4EE] bg-[#F9FBFF] px-3 text-xs font-bold text-[#193052] sm:h-11">
                        <option value="all">All accounts</option>
                        <option value="cash">Cash</option>
                        <option value="green">Green Coin</option>
                        <option value="yellow">Yellow Coin</option>
                        <option value="blue">Blue Coin</option>
                        <option value="cv">CV</option>
                      </select>
                    )}
                    {/* Date Filter */}

                    <div className="relative min-w-0">
                      <select
                        aria-label="Filter wallet activity by date"
                        value={dateFilter}
                        onChange={(e) => {
                          setDateFilter(
                            e.target.value as DateFilter
                          );
                          setPage(1);
                        }}
                        className="h-10 w-full cursor-pointer appearance-none rounded-[11px] border border-[#DCE4EE] bg-[#F9FBFF] px-3 pr-9 text-[11px] font-bold text-[#193052] outline-none transition focus:border-[#5B7FBB] focus:bg-white focus:ring-4 focus:ring-blue-500/10 sm:h-11 sm:rounded-[12px] sm:text-[12px]"
                      >
                        {DATE_FILTER_OPTIONS.map((option) => (
                          <option
                            key={option.value}
                            value={option.value}
                          >
                            {option.label}
                          </option>
                        ))}
                      </select>

                      <ChevronRight
                        size={15}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[#7D8CA0]"
                      />
                    </div>

                  </div>

              </div>


                  <div className="min-w-0 px-3.5 pt-4 sm:px-6">
                    {!loading && displayRows.length > 0 && (
                      <HistoryTable entries={displayRows} tab={tab} />
                    )}
                    {/* ============================================
                        EMPTY STATE
                    ============================================ */}

                    {!loading && !rows.length && (

                      <div className="flex min-h-[165px] min-w-0 flex-col items-center justify-center gap-2 px-2 text-center sm:min-h-[175px]">

                        <History
                          size={25}
                          className="text-[#AFB8C5]"
                        />

                        <p className="text-[11px] font-semibold text-[#6E7A8C] sm:text-[12px]">
                          {search || asset !== "all" || dateFilter !== "all"
                            ? "No matching records"
                            : tab === "matchingBonus" ? "No matching bonus entries" : "No records available"}
                        </p>

                        {(search || asset !== "all" || dateFilter !== "all") && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearch("");
                              setAsset("all");
                              setDateFilter("all");
                              setPage(1);
                            }}
                            className="mt-1 text-[10px] font-bold text-[#315E9E] underline underline-offset-2 sm:text-[11px]"
                          >
                            Clear search and filters
                          </button>
                        )}

                      </div>

                    )}

                    {/* ============================================
                        LOADING
                    ============================================ */}

                    {loading && (

                      <div className="flex min-h-[165px] items-center justify-center gap-2 text-[11px] text-[#8793A3] sm:min-h-[175px] sm:text-[12px]">
                        <Loader2
                          size={17}
                          className="animate-spin"
                        />
                        Loading wallet data...
                      </div>

                    )}

                  </div>

                  {/* =================================================
                      PAGINATION
                  ================================================= */}

                  <div className="mt-4 flex min-w-0 flex-col gap-3 border-t border-[#ECEFF3] px-3.5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">

                    {/* Rows / Count */}

                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-[10px] text-[#7E8A9A] sm:justify-start sm:gap-3">

                      <label className="flex shrink-0 items-center gap-2">
                        <span>Rows</span>

                        <select
                          aria-label="Rows per page"
                          className="rounded-[8px] border border-[#E0E5EC] bg-white px-2 py-1.5 text-[10px] text-[#303A49] outline-none focus:border-[#8AA5C9] sm:text-[11px]"
                          value={pageSize}
                          onChange={(e) => {
                            setPageSize(Number(e.target.value));
                            setPage(1);
                          }}
                        >
                          {PAGE_SIZES.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>

                      <span className="whitespace-nowrap">
                        Showing {startRow}–{endRow} of {rows.length}
                      </span>

                    </div>

                    {/* Page Controls */}

                    <div className="flex items-center justify-center gap-2 self-end sm:self-auto">

                      <button
                        aria-label="Previous page"
                        type="button"
                        disabled={currentPage <= 1}
                        onClick={() =>
                          setPage((p) => Math.max(1, p - 1))
                        }
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E6E9EE] text-[#647084] transition hover:bg-[#F5F7FA] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ChevronLeft size={15} />
                      </button>

                      <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-[#171717] px-2 text-[11px] font-bold text-white">
                        {currentPage}
                      </span>

                      <span className="whitespace-nowrap text-[10px] text-[#8791A0]">
                        / {totalPages}
                      </span>

                      <button
                        aria-label="Next page"
                        type="button"
                        disabled={currentPage >= totalPages}
                        onClick={() =>
                          setPage((p) =>
                            Math.min(totalPages, p + 1)
                          )
                        }
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E6E9EE] text-[#647084] transition hover:bg-[#F5F7FA] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ChevronRight size={15} />
                      </button>

                    </div>

                  </div>


                  {cursor != null && (
                    <div className="border-t border-slate-100 p-3 text-center text-xs">
                      <button type="button" className="font-bold text-blue-800 disabled:opacity-50"
                        disabled={fetching} onClick={() => void fetchWallet(true, cursor)}>
                        {fetching ? "Loading…" : "Load more wallet history"}
                      </button>
                      <p className="mt-1 text-slate-500">Search and filters cover loaded records.</p>
                    </div>
                  )}
            </section>

          </div>
        </main>
      </div>

      {/* =================================================
          REDEEM MODAL
      ================================================= */}

      {redeemOpen && balances && (
        <RedeemModal
          balances={balances}
          busy={redeeming}
          onClose={() => {
            if (!redeeming) {
              setRedeemOpen(false);
            }
          }}
          onConfirm={handleRedeem}
        />
      )}

    </div>
  );
}