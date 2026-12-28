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
  WalletTransaction,
  WalletWithdrawal,
  amountColor,
  dateFmt,
  fmt,
  friendly,
  getCoinTransactionAmount,
  getErrorMessage,
  getWalletTransactionAmount,
  isWithinDateFilter,
  numberOf,
  signed,
} from "@/features/distributor/routes/wallet/wallet.parts/support";

import { RedeemModal } from "@/features/distributor/routes/wallet/wallet.parts/RedeemModal";

export default function WalletPage() {
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [wallet, setWallet] = useState<WalletPayload | null>(null);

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

  const fetchWallet = useCallback(async (silent = false) => {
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
        "https://www.indiekonnect.com/backend/api/distributor/wallet",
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
        setWallet(payload.data);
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

  /* =========================================================
     NET PAYABLE
     cash_bal_estimated_net_inr poore cash balance ka total hai,
     isliye sirf latest cash_bal transaction par dikhate hain.
  ========================================================= */

  const latestCashTxnId = (
    wallet?.transactions as
    | (WalletTransaction & { point_type?: string })[]
    | undefined
  )?.find((t) => t.point_type === "cash_bal")?.id;

  const estimatedNetInr = (
    balances as { cash_bal_estimated_net_inr?: number | string } | undefined
  )?.cash_bal_estimated_net_inr;

  const getRowNetPayable = (t: WalletTransaction): number | null => {
    const row = t as WalletTransaction & {
      net_amount_inr?: number | string | null;
    };

    const value =
      latestCashTxnId !== undefined && t.id === latestCashTxnId
        ? estimatedNetInr
        : (row.net_payable_inr ?? row.net_amount_inr);

    return value == null ? null : numberOf(value);
  };

  /* =========================================================
     TRANSACTIONS FILTER
  ========================================================= */

  const visibleTransactions = useMemo(() => {
    const needle = search.toLowerCase().trim();

    return (wallet?.transactions ?? []).filter((item) => {
      const matchesDate = isWithinDateFilter(
        item.date,
        dateFilter
      );

      if (!matchesDate) return false;

      const matchesSearch =
        !needle ||
        [
          item.date,
          item.category,
          item.description,
          item.id,
          item.order_id,
          item.related_member,
          item.wallet_change_inr,
          item.net_payable_inr,
          item.yellow_coin,
          item.green_coin,
          item.blue_coin,
        ].some((v) =>
          String(v ?? "").toLowerCase().includes(needle)
        );

      return matchesSearch;
    });
  }, [wallet?.transactions, search, dateFilter]);

  /* =========================================================
     WITHDRAWAL FILTER
  ========================================================= */

  const visibleWithdrawals = useMemo(() => {
    const needle = search.toLowerCase().trim();

    return (wallet?.withdrawals ?? []).filter((item) => {
      const matchesDate = isWithinDateFilter(
        item.date,
        dateFilter
      );

      if (!matchesDate) return false;

      const matchesSearch =
        !needle ||
        [
          item.id,
          item.date,
          item.amount_inr,
          item.net_payable_inr,
          item.status,
          item.remark,
        ].some((v) =>
          String(v ?? "").toLowerCase().includes(needle)
        );

      return matchesSearch;
    });
  }, [wallet?.withdrawals, search, dateFilter]);

  /* =========================================================
     ACTIVE TAB DATA
  ========================================================= */

  const rows: WalletTransaction[] | WalletWithdrawal[] =
    tab === "transactions"
      ? visibleTransactions
      : tab === "withdrawals"
        ? visibleWithdrawals
        : [];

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

                {tab !== "matchingBonus" && (
                  <span className="w-fit shrink-0 rounded-full border border-[#E6EAF0] bg-[#F8F9FB] px-2.5 py-1 text-[10px] font-bold text-[#7C8797]">
                    {tab === "transactions"
                      ? visibleTransactions.length
                      : visibleWithdrawals.length}{" "}
                    records
                  </span>
                )}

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

                {tab !== "matchingBonus" && (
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
                        placeholder={`Search ${tab}...`}
                        className="h-10 w-full min-w-0 rounded-[11px] border border-[#DCE4EE] bg-[#F9FBFF] pl-10 pr-3 text-[12px] font-medium text-[#193052] outline-none placeholder:text-[#9BA9BA] transition focus:border-[#5B7FBB] focus:bg-white focus:ring-4 focus:ring-blue-500/10 sm:h-11 sm:rounded-[12px] sm:px-4 sm:pl-10 sm:text-[13px]"
                      />
                    </div>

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
                )}

              </div>

              {/* =================================================
                  MATCHING BONUS EMPTY STATE
              ================================================= */}

              {tab === "matchingBonus" ? (

                <div className="px-3.5 pb-5 pt-4 sm:px-6 sm:pb-6">

                  <div className="flex min-h-[190px] min-w-0 flex-col items-center justify-center gap-3 rounded-[16px] border border-dashed border-[#E2E8F0] bg-[#FCFDFF] px-3 text-center sm:min-h-[220px]">

                    <History
                      size={28}
                      strokeWidth={2}
                      className="text-[#AFB8C5]"
                    />

                    <p className="text-[12px] font-semibold text-[#6E7A8C] sm:text-[13px]">
                      {loading
                        ? "Loading matching bonus..."
                        : "Data Not Found"}
                    </p>

                  </div>

                </div>

              ) : (

                <>

                  {/* =================================================
                      TRANSACTIONS / PAYOUTS
                  ================================================= */}

                  <div className="min-w-0 px-3.5 pt-4 sm:px-6">

                    {/* ============================================
                        MOBILE CARDS
                    ============================================ */}

                    {!loading && displayRows.length > 0 && (

                      <div className="grid min-w-0 grid-cols-1 gap-3 lg:hidden">

                        {/* Transactions Cards */}

                        {tab === "transactions"
                          ? (displayRows as WalletTransaction[]).map(
                            (t) => {
                              const walletAmount =
                                getWalletTransactionAmount(t);

                              const netPayableAmount =
                                getRowNetPayable(t);

                              const coins = [
                                {
                                  label: "Green",
                                  value: getCoinTransactionAmount(
                                    t.green_coin,
                                    t
                                  ),
                                },
                                {
                                  label: "Yellow",
                                  value: getCoinTransactionAmount(
                                    t.yellow_coin,
                                    t
                                  ),
                                },
                                {
                                  label: "Blue",
                                  value: getCoinTransactionAmount(
                                    t.blue_coin,
                                    t
                                  ),
                                },
                              ];

                              return (
                                <article
                                  key={t.id}
                                  className="min-w-0 overflow-hidden rounded-[15px] border border-[#E4EAF2] bg-[#FCFDFF] p-3.5 shadow-sm sm:rounded-[16px] sm:p-4"
                                >

                                  <div className="flex min-w-0 items-start justify-between gap-2.5">

                                    <div className="min-w-0 flex-1">
                                      <p className="text-[10px] font-semibold text-[#76869B] sm:text-[11px]">
                                        {dateFmt(t.date)}
                                      </p>

                                      <span className="mt-2 inline-flex max-w-full break-words rounded-full bg-[#EDF2F9] px-2.5 py-1 text-[9px] font-semibold text-[#527099] sm:text-[10px]">
                                        {friendly(t.category)}
                                      </span>
                                    </div>

                                    <div className="min-w-0 shrink-0 text-right">
                                      <p
                                        className={`break-words text-[14px] font-extrabold tabular-nums sm:text-[16px] ${amountColor(walletAmount)}`}
                                      >
                                        {signed(walletAmount, "₹")}
                                      </p>

                                      {netPayableAmount !== null && (
                                        <p
                                          className={`mt-1 max-w-[135px] text-[9px] font-semibold tabular-nums sm:max-w-none sm:text-[11px] ${amountColor(netPayableAmount)}`}
                                        >
                                          Net Payable:{" "}
                                          {signed(
                                            netPayableAmount,
                                            "₹"
                                          )}
                                        </p>
                                      )}
                                    </div>

                                  </div>

                                  {/* Coin Breakdown */}

                                  <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-[11px] bg-white p-2.5 text-center ring-1 ring-[#EDF1F5] sm:gap-2 sm:p-3">

                                    {coins.map(({ label, value }) => (
                                      <div
                                        key={label}
                                        className="min-w-0"
                                      >
                                        <p className="truncate text-[9px] font-medium text-[#77869A] sm:text-[10px]">
                                          {label}
                                        </p>

                                        <p
                                          className={`mt-1 break-words text-[11px] font-bold tabular-nums sm:text-[12px] ${amountColor(value)}`}
                                        >
                                          {signed(value)}
                                        </p>
                                      </div>
                                    ))}

                                  </div>

                                </article>
                              );
                            }
                          )

                          : (

                            /* Payout Cards */

                            (displayRows as WalletWithdrawal[]).map(
                              (w) => (
                                <article
                                  key={w.id}
                                  className="min-w-0 overflow-hidden rounded-[15px] border border-[#E4EAF2] bg-[#FCFDFF] p-3.5 sm:rounded-[16px] sm:p-4"
                                >

                                  <div className="flex min-w-0 items-start justify-between gap-2.5">

                                    <div className="min-w-0">
                                      <p className="text-[10px] text-[#77869A] sm:text-[11px]">
                                        {dateFmt(w.date)}
                                      </p>

                                      <p className="mt-1 text-[12px] font-bold text-[#1A2D4D] sm:text-[13px]">
                                        Withdrawal #{w.id}
                                      </p>
                                    </div>

                                    <div className="min-w-0 shrink-0 text-right">
                                      <p className="text-[14px] font-extrabold text-[#DC4545] sm:text-[17px]">
                                        {signed(
                                          -Math.abs(
                                            numberOf(w.amount_inr)
                                          ),
                                          "₹"
                                        )}
                                      </p>

                                      {w.net_payable_inr != null && (
                                        <p className="mt-1 text-[9px] font-bold text-[#DC4545] sm:text-[11px]">
                                          Net Payable: ₹
                                          {fmt(w.net_payable_inr)}
                                        </p>
                                      )}
                                    </div>

                                  </div>

                                  <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-[#EDF1F5] pt-3">

                                    <span
                                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${String(w.status ?? "").toLowerCase() ===
                                          "paid"
                                          ? "bg-[#E9F7EF] text-[#168452]"
                                          : "bg-[#FFF5E5] text-[#9F7626]"
                                        }`}
                                    >
                                      {friendly(w.status)}
                                    </span>

                                    <span className="min-w-0 break-words text-right text-[10px] text-[#68788B]">
                                      {friendly(w.remark)}
                                    </span>

                                  </div>

                                </article>
                              )
                            )
                          )}

                      </div>

                    )}

                    {/* ============================================
                        DESKTOP TABLE
                    ============================================ */}

                    <div className="hidden max-w-full overflow-x-auto lg:block">

                      {tab === "transactions" ? (

                        <table className="w-full min-w-[790px] border-collapse text-left">

                          <thead>
                            <tr className="border-b border-[#E9EDF2] bg-[#F7F9FD] text-[11px] font-bold uppercase tracking-[.03em] text-[#677992]">

                              {[
                                "Date",
                                "Category",
                                "Wallet Change",
                                "Net Payable",
                                "Green",
                                "Yellow",
                                "Blue",
                              ].map((h) => (
                                <th
                                  key={h}
                                  className="whitespace-nowrap px-3 py-3 first:pl-0"
                                >
                                  {h}
                                </th>
                              ))}

                            </tr>
                          </thead>

                          <tbody>

                            {(displayRows as WalletTransaction[]).map(
                              (t) => {
                                const walletAmount =
                                  getWalletTransactionAmount(t);

                                const netPayableAmount =
                                  getRowNetPayable(t);

                                const coinValues = [
                                  getCoinTransactionAmount(
                                    t.green_coin,
                                    t
                                  ),
                                  getCoinTransactionAmount(
                                    t.yellow_coin,
                                    t
                                  ),
                                  getCoinTransactionAmount(
                                    t.blue_coin,
                                    t
                                  ),
                                ];

                                return (
                                  <tr
                                    key={t.id}
                                    className="border-b border-[#EFF1F4] text-[12px] text-[#475367] transition-colors hover:bg-[#F7FAFF] last:border-0"
                                  >

                                    <td className="whitespace-nowrap px-3 py-3.5 pl-0">
                                      {dateFmt(t.date)}
                                    </td>

                                    <td className="px-3 py-3.5">
                                      <span className="rounded-md bg-[#F3F5F8] px-2 py-1 font-semibold text-[#515F73]">
                                        {friendly(t.category)}
                                      </span>
                                    </td>

                                    <td
                                      className={`px-3 py-3.5 font-bold ${amountColor(walletAmount)}`}
                                    >
                                      {signed(walletAmount, "₹")}
                                    </td>

                                    <td
                                      className={`whitespace-nowrap px-3 py-3.5 font-bold ${amountColor(netPayableAmount ?? 0)}`}
                                    >
                                      {netPayableAmount !== null
                                        ? signed(
                                          netPayableAmount,
                                          "₹"
                                        )
                                        : "—"}
                                    </td>

                                    {coinValues.map((value, i) => (
                                      <td
                                        key={i}
                                        className={`px-3 py-3.5 font-semibold ${amountColor(value)}`}
                                      >
                                        {signed(value)}
                                      </td>
                                    ))}

                                  </tr>
                                );
                              }
                            )}

                          </tbody>

                        </table>

                      ) : (

                        <table className="w-full min-w-[720px] border-collapse text-left">

                          <thead>
                            <tr className="border-b border-[#E9EDF2] bg-[#F7F9FD] text-[11px] font-bold uppercase tracking-[.03em] text-[#677992]">

                              {[
                                "Date",
                                "Withdrawal ID",
                                "Amount",
                                "Net Payable",
                                "Status",
                                "Remark",
                              ].map((h) => (
                                <th
                                  key={h}
                                  className="px-3 py-3 first:pl-0"
                                >
                                  {h}
                                </th>
                              ))}

                            </tr>
                          </thead>

                          <tbody>

                            {(displayRows as WalletWithdrawal[]).map(
                              (w) => (
                                <tr
                                  key={w.id}
                                  className="border-b border-[#EFF1F4] text-[12px] text-[#475367] transition-colors hover:bg-[#F7FAFF] last:border-0"
                                >

                                  <td className="whitespace-nowrap px-3 py-4 pl-0">
                                    {dateFmt(w.date)}
                                  </td>

                                  <td className="px-3 py-4 font-bold">
                                    #{w.id}
                                  </td>

                                  <td className="px-3 py-4 font-bold text-[#DC4545]">
                                    {signed(
                                      -Math.abs(
                                        numberOf(w.amount_inr)
                                      ),
                                      "₹"
                                    )}
                                  </td>

                                  <td className="whitespace-nowrap px-3 py-4 font-bold text-[#DC4545]">
                                    {w.net_payable_inr != null
                                      ? `₹${fmt(w.net_payable_inr)}`
                                      : "—"}
                                  </td>

                                  <td className="px-3 py-4">
                                    <span
                                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${String(w.status ?? "").toLowerCase() ===
                                          "paid"
                                          ? "bg-[#ECF8F1] text-[#238C5D]"
                                          : "bg-[#F7F3E9] text-[#9F7A2D]"
                                        }`}
                                    >
                                      {friendly(w.status)}
                                    </span>
                                  </td>

                                  <td className="px-3 py-4">
                                    {friendly(
                                      w.remark || "Commission Payout"
                                    )}
                                  </td>

                                </tr>
                              )
                            )}

                          </tbody>

                        </table>

                      )}

                    </div>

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
                          {search || dateFilter !== "all"
                            ? "No matching records"
                            : "No records available"}
                        </p>

                        {(search || dateFilter !== "all") && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearch("");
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

                  {/* =================================================
                      API PAGINATION NOTE
                  ================================================= */}

                  {wallet?.has_more_transactions &&
                    tab === "transactions" && (
                      <p className="border-t border-[#F0F2F4] px-3.5 py-3 text-[10px] leading-4 text-[#8C6B34] sm:px-5">
                        The API reports additional transactions beyond
                        this response. Pagination here covers the
                        currently returned records only.
                      </p>
                    )}

                </>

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