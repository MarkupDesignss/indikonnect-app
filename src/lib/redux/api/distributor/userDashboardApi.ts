
import { baseApi } from "@/lib/redux/api/baseApi";

// Shared event: DashboardHeader -> DistributorDashboardPage
export const DASHBOARD_WEEK_CHANGE_EVENT =
  "distributor-dashboard-week-change";

export interface DashboardQueryArgs {
  year: number;
  week_no: number;
}

// =====================================================
// DASHBOARD USER
// =====================================================

export interface DashboardUser {
  name: string;
  email: string;
  account_type: string;
  member_since: string;
  ba_id?: string;
  distributor_id?: string;
}

// =====================================================
// DASHBOARD STATS
// =====================================================

export interface DashboardStats {
  total_orders: number;
  wishlist: number;
  points_earned: string;
  points_unit?: string;
  reviews: number;
  average_rating: number;
  cart_items: number;
}

// =====================================================
// DASHBOARD IMAGE
// =====================================================

export interface DashboardImage {
  id: number;
  image_url: string;
  is_primary: boolean;
}

// =====================================================
// DASHBOARD WISHLIST ITEM
// =====================================================

export interface DashboardWishlistItem {
  id: number;
  product_id: number;
  product_code: string;
  name: string;
  slug: string;
  retail_price: string;
  distributor_price: string;
  images: DashboardImage[];
  added_at: string;
}

// =====================================================
// DASHBOARD CART ITEM
// =====================================================

export interface DashboardCartItem {
  id: number;
  product_id: number;
  product_code: string;
  name: string;
  slug: string;
  quantity: number;
  unit_price: string;
  line_total: string | number;
  currency?: string;
  images: DashboardImage[];
}

// =====================================================
// DASHBOARD ACTIVITY
// =====================================================

export interface DashboardActivity {
  type: string;
  event: string;
  created_at: string;
  updated_at: string;
  created_timestamp: number;
  updated_timestamp: number;
  product_id?: number;
  wishlist_id?: number;
  quantity?: number;
  product_name?: string;
  points_earned?: string;
  points_unit?: string;
  status?: string;
  order_reference?: string;
  sales_week?: number | string | null;
  settlement_week?: number | string | null;
}

// =====================================================
// WEEKLY CV
// =====================================================

export interface WeeklyCV {
  year?: number | string | null;
  week_no?: number | string | null;
  week_label?: string | null;
  left_cv?: number | string | null;
  right_cv?: number | string | null;
  total_cv?: number | string | null;
  transaction_count?: number | string | null;
  source?: string;
  scope?: string;
  status?: string;
}

// =====================================================
// IGNITE DASHBOARD
// =====================================================

export interface IgniteDashboard {
  member_id?: number;
  ba_id?: string;

  rank_no?: number;
  base_rank_no?: number;
  eligible_rank_no?: number;

  cv_left?: number | string;
  cv_right?: number | string;

  floating_cv_left?: number | string;
  floating_cv_right?: number | string;

  total_cv_left?: number | string;
  total_cv_right?: number | string;

  weekly_cv?: WeeklyCV | null;
  weekly_left_cv?: number | string;
  weekly_right_cv?: number | string;

  retail_profit_usd?: number | string;
  retail_profit_inr?: number | string;

  weekly_pairing_usd?: number | string;
  weekly_pairing_inr?: number | string;

  cash_bal?: number | string;
  cash_bal_usd?: number | string;
  cash_bal_inr?: number | string;

  green_bal?: number | string;
  green_value_usd?: number | string;
  green_value_inr?: number | string;

  yellow_bal?: number | string;
  yellow_value_usd?: number | string;
  yellow_value_inr?: number | string;

  blue_bal?: number | string;
  blue_value_usd?: number | string;
  blue_value_inr?: number | string;

  exchange_rate?: number | string;
  base_currency?: string;
  display_currency?: string;

  membership_status?: string;
  total_steps?: number;
  qualified_at?: string;
  is_placed?: boolean;
  placement_leg?: number;

  tc_bank_available?: number | string;

  far_left_id?: number;
  far_left_ba_id?: string;
  far_right_id?: number;
  far_right_ba_id?: string;

  tds_summary?: Record<string, unknown>;
  commission_breakdown?: Record<string, unknown>;
  commissions_history?: unknown[];

  [key: string]: unknown;
}

// =====================================================
// DASHBOARD LATEST ORDER
// =====================================================

export interface DashboardLatestOrder {
  order_reference?: string;
  order_number?: string;
  reference?: string;
  order_date?: string;
  status?: string;
  total_amount?: string | number;
  total_payable?: string | number;
  created_at?: string;
  items?: unknown[];
  [key: string]: unknown;
}

// =====================================================
// SALES CALENDAR
// =====================================================

export interface DashboardSalesWeek {
  week_no: number;
  start: string;
  end: string;
  payout_date?: string;
  is_current: boolean;
  is_settled?: boolean;
}

export interface DashboardSalesMonth {
  month_no: number;
  label: string;
  is_current: boolean;
  weeks: DashboardSalesWeek[];
}

export interface DashboardSalesCalendar {
  year: number;
  all_months: DashboardSalesMonth[];
  current_week?: {
    year?: number;
    week_no?: number;
    start?: string;
    end?: string;
  };
}

// =====================================================
// USER DASHBOARD RESPONSE
// =====================================================

export interface UserDashboardResponse {
  success: boolean;
  message?: string;

  data: {
    user: DashboardUser;

    currency?: {
      base: string;
      display: string;
    };

    stats: DashboardStats;

    latest_order: DashboardLatestOrder | null;

    recent_activity: DashboardActivity[];

    wishlist: DashboardWishlistItem[];

    cart: DashboardCartItem[];

    ignite: IgniteDashboard | null;

    sales_calendar?: DashboardSalesCalendar;

    [key: string]: unknown;
  };
}

// =====================================================
// CREATE CORRECTION REQUEST
// =====================================================

export type CorrectionRequestType = "email_request" | "phone_request";

export interface CreateCorrectionRequestPayload {
  type: CorrectionRequestType;
  reason: string;
}

export interface CreateCorrectionRequestResponse {
  success?: boolean;
  status?: boolean;
  message?: string;
  data?: unknown;
  errors?: Record<string, string | string[]>;
}

// =====================================================
// AVAILABLE PLACEMENTS
// =====================================================

export interface AvailablePlacement {
  ba_id: string;
  member_id: number;
  display_label: string;
  left_available: boolean;
  right_available: boolean;
}

export interface AvailablePlacementsResponse {
  success: boolean;
  data: AvailablePlacement[];
  total: number;
}

// =====================================================
// PLACE BANKED TC
// =====================================================

export interface PlaceBankedTcPayload {
  ba_id: string;
  placement_ba_id: string;
  side: 1 | 2;
}

export interface PlaceBankedTcResponse {
  success?: boolean;
  status?: boolean;
  message?: string;
  data?: unknown;
  errors?: Record<string, string | string[]>;
}

// =====================================================
// REDEEM COINS
// =====================================================

export type RedeemPointType = "yellow_bal" | "blue_bal";

export interface RedeemCoinsPayload {
  coins_to_redeem: number;
  point_type: RedeemPointType;
}

export interface RedeemCoinsResponse {
  success?: boolean;
  status?: boolean;
  message?: string;
  data?: unknown;
  errors?: Record<string, string | string[]>;
}

// =====================================================
// MY ACCOUNTS
// =====================================================

export interface MyAccount {
  account_id: string;
  member_id: number;
  rank: string;
  status: string;
  type: string;
}

export interface MyAccountsResponse {
  success: boolean;
  data: MyAccount[];
  total: number;
}

// =====================================================
// TC BANK
// =====================================================

export interface TCBankBalances {
  available_balance: number;
  qualified_status: string;
  zone_tc_cv_price: number;
}

export interface TCBankMyAccount {
  account_id: string;
  member_id: number;
  rank_no: number;
  status: string;
  qualified: boolean;
  type: string;
}

export interface TCBankAvailableSlot {
  ba_id: string;
  member_id: number;
  display_label: string;
  left_available: boolean;
  right_available: boolean;
}

export interface TCBankDashboardData {
  balances: TCBankBalances;
  my_accounts: TCBankMyAccount[];
  available_slots: TCBankAvailableSlot[];
  tc_transactions: unknown[];
}

export interface TCBankDashboardResponse {
  success: boolean;
  data: TCBankDashboardData;
}

// =====================================================
// USER DASHBOARD API
// =====================================================

export const userDashboardApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // -------------------------------------------------
    // GET USER DASHBOARD
    // Now supports year and week_no
    // -------------------------------------------------

    getUserDashboard: builder.query<
      UserDashboardResponse,
      DashboardQueryArgs | void
    >({
      query: (params) => ({
        url: "/user/dashboard",
        method: "GET",

        params: params
          ? {
              year: params.year,
              week_no: params.week_no,
            }
          : undefined,
      }),

      providesTags: ["UserDashboard"],
    }),

    // -------------------------------------------------
    // CREATE CORRECTION REQUEST
    // -------------------------------------------------

    createCorrectionRequest: builder.mutation<
      CreateCorrectionRequestResponse,
      CreateCorrectionRequestPayload
    >({
      query: (body) => ({
        url: "/correction-requests",
        method: "POST",
        body,
      }),
    }),

    // -------------------------------------------------
    // GET AVAILABLE PLACEMENTS
    // -------------------------------------------------

    getAvailablePlacements: builder.query<
      AvailablePlacementsResponse,
      void
    >({
      query: () => ({
        url: "/distributor/genealogy/available-placements",
        method: "GET",
      }),

      providesTags: ["AvailablePlacements"],
    }),

    // -------------------------------------------------
    // PLACE BANKED TC
    // -------------------------------------------------

    placeBankedTc: builder.mutation<
      PlaceBankedTcResponse,
      PlaceBankedTcPayload
    >({
      query: (body) => ({
        url: "/distributor/genealogy/place-banked-tc",
        method: "POST",
        body,
      }),

      invalidatesTags: [
        "UserDashboard",
        "AvailablePlacements",
      ],
    }),

    // -------------------------------------------------
    // GET TC BANK DASHBOARD
    // -------------------------------------------------

    getTcBankDashboard: builder.query<
      TCBankDashboardResponse,
      void
    >({
      query: () => ({
        url: "/distributor/genealogy/tc-bank-dashboard",
        method: "GET",
      }),

      providesTags: ["TCBankDashboard"],
    }),

    // -------------------------------------------------
    // REDEEM COINS
    // -------------------------------------------------

    redeemCoins: builder.mutation<
      RedeemCoinsResponse,
      RedeemCoinsPayload
    >({
      query: (body) => ({
        url: "/distributor/coins/redeem",
        method: "POST",
        body,
      }),

      invalidatesTags: ["UserDashboard"],
    }),

    // -------------------------------------------------
    // GET MY ACCOUNTS
    // -------------------------------------------------

    getMyAccounts: builder.query<
      MyAccountsResponse,
      void
    >({
      query: () => ({
        url: "/distributor/genealogy/my-accounts",
        method: "GET",
      }),

      providesTags: ["MyAccounts"],
    }),
  }),
});

// =====================================================
// EXPORT HOOKS
// =====================================================

export const {
  useGetUserDashboardQuery,
  useCreateCorrectionRequestMutation,
  useGetAvailablePlacementsQuery,
  usePlaceBankedTcMutation,
  useRedeemCoinsMutation,
  useGetMyAccountsQuery,
  useGetTcBankDashboardQuery,
} = userDashboardApi;

export default userDashboardApi;
