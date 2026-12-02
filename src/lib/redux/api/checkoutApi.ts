import { baseApi } from "@/lib/redux/api/baseApi";

// =========================================================
// CHECKOUT SUMMARY ITEM
// =========================================================
export interface CheckoutSummaryItem {
  product_id: number;
  product_name: string;
  product_code: string;
  quantity: number;
  unit_price: number;
  tax_category: string;
  tax_rate: string;
  taxable_value: number;
  cgst: number;
  sgst: number;
  igst: number;
  total_tax: number;
  line_total: number;
}

// =========================================================
// CHECKOUT SUMMARY RESPONSE
// =========================================================
export interface CheckoutSummaryResponse {
  success: boolean;
  data: {
    subtotal: number;
    coupon_discount: number;
    coupon: {
      code: string;
      title: string;
      type: string;
      value: string;
      discount_amount: number;
    } | null;
    subtotal_after_discount: number;
    product_tax_breakdown: Record<
      string,
      {
        product_id?: number;
        product_name: string;
        product_code: string;
        quantity: number;
        unit_price: number;
        tax_category: string;
        tax_rate: string;
        taxable_value: number;
        tax_amount: number;
        line_total_after_tax: number;
        primary_image?: string;
        images?: {
          id: number;
          image: string;
          image_url: string;
          is_primary: boolean;
          sort_order: number;
        }[];
      }
    >;
    additional_tax_on_subtotal: {
      description: string;
      rate: string;
      amount: number;
    } | null;
    total_tax: number;
    tax_by_category: {
      category: string;
      rate: string;
      taxable_amount: number;
      tax_amount: number;
      cgst: number;
      sgst: number;
      igst: number;
      is_gst: boolean;
    }[];
    shipping_cost: number;
    shipping_method: {
      id?: number;
      name?: string;
      code?: string;
    } | null;
    subtotal_after_discount_and_tax: number;
    coin_balance: number;
    max_coins_redeemable: number;
    coins_used: number;
    amount_redeemed: number;
    coin_redemption: {
      coins_used: number;
      amount_redeemed: number;
    } | null;
    grand_total: number;
    items: CheckoutSummaryItem[];
    tax_breakdown: {
      product_name: string;
      tax_category: string;
      rate: string;
      cgst: number;
      sgst: number;
      igst: number;
    }[];
    delivery_address: {
      id: number;
      full_address: string;
      state: string;
    } | null;
    summary: {
      subtotal: number;
      less_coupon: number;
      net_subtotal: number;
      product_gst_18: number;
      product_other_tax: number;
      additional_gst_on_subtotal: number;
      total_tax: number;
      plus_shipping: number;
      less_coins: number;
      grand_total: number;
    };
  };
  message?: string;
}

// =========================================================
// CHECKOUT SUMMARY PARAMS
// =========================================================
export interface CheckoutSummaryParams {
  checkout_type?: "cart" | "buy_now";
  address_id?: number;
  coupon_code?: string;
  coins?: number;
  redemption_id?: number | string;

  // Buy Now
  product_id?: number;
  quantity?: number;
}

// =========================================================
// APPLY COINS REQUEST
// =========================================================
export interface ApplyCoinsRequest {
  coins: number;
  point_type: string;
}

// =========================================================
// APPLY COINS RESPONSE
// =========================================================
export interface ApplyCoinsResponse {
  success?: boolean;
  message?: string;
  redemption_id?: number | string;
  coins?: number;
  amount_redeemed?: number;
  data?: {
    redemption_id?: number | string;
    coins?: number;
    amount_redeemed?: number;
    [key: string]: unknown;
  };
}

// =========================================================
// UPDATE CV ALLOCATION REQUEST
// =========================================================

export type UpdateCVAllocationItem =
  | {
      ba_id: string;
      cv: number;
    }
  | {
      extra_tc: number;
      cv: number;
    };

export interface UpdateCVAllocationExtraTc {
  placement_member_id: number;
  side: 1 | 2;
}

export interface UpdateCVAllocationRequest {
  allocations: UpdateCVAllocationItem[];
  extra_tcs: UpdateCVAllocationExtraTc[];
}

// =========================================================
// UPDATE CV ALLOCATION RESPONSE
// =========================================================

export interface UpdateCVAllocationResponse {
  success?: boolean;
  message?: string;
  data?: {
    allocations?: Array<{
      ba_id?: string;
      extra_tc?: number;
      target?: string;
      label?: string;
      cv?: number | string;
      reason?: string;
    }>;
    extra_tcs?: Array<{
      index?: number;
      label?: string;
      placement_member_id?: number;
      placement_ba_id?: string;
      side?: number;
      cv?: number | string;
    }>;
    total_cv?: number | string;
    allocated_cv?: number | string;
    remaining_cv?: number | string;
    [key: string]: unknown;
  };
}

// =========================================================
// PLACE ORDER REQUEST
// =========================================================
export interface PlaceOrderRequest {
  address_id: number;
  grand_total: number;
  payment_gateway: "razorpay" | string;
  checkout_type: "cart" | "buy_now";

  // Coins redemption
  redemption_id?: number | string;

  // Buy Now
  product_id?: number;
  quantity?: number;

  summary_data?: {
    subtotal: number;
    coupon_discount: number;
    coupon_code: string | null;
    shipping_charge: number;
    coin_redeemed?: number;
    amount_redeemed?: number;
    total_tax: number;
    net_subtotal: number;
    tax_breakdown?: unknown[];
  };
}

// =========================================================
// PLACE ORDER RESPONSE
// =========================================================
export interface PlaceOrderOrder {
  order_id: number;
  order_reference: string;
  subtotal: string | number;
  shipping_charge: string | number;
  total_tax: string | number;
  total_payable: string | number;
}

export interface PlaceOrderResponse {
  success?: boolean;
  message?: string;
  order_group_id?: string;
  order_ids?: number[];
  order_references?: string[];
  total_orders?: number;
  total_amount?: number | string;
  razorpay_order_id?: string;
  razorpay_key?: string;
  status?: string;
  checkout_type?: string;
  tax_split?: {
    delivery_state?: string;
    supplier_state?: string;
    total_cgst?: number;
    total_sgst?: number;
    total_igst?: number;
  };
  orders?: PlaceOrderOrder[];
  data?: {
    order_group_id?: string;
    order_ids?: number[];
    order_references?: string[];
    total_orders?: number;
    total_amount?: number | string;
    razorpay_order_id?: string;
    razorpay_key?: string;
    status?: string;
    checkout_type?: string;
    tax_split?: {
      delivery_state?: string;
      supplier_state?: string;
      total_cgst?: number;
      total_sgst?: number;
      total_igst?: number;
    };
    orders?: PlaceOrderOrder[];
    order_id?: number;
    order_reference?: string;
    amount?: string | number;
  };
}

// =========================================================
// CONFIRMED ORDER IMAGE
// =========================================================
export interface ConfirmedOrderImage {
  id?: number;
  image_url?: string;
  image?: string;
  is_primary?: boolean;
  sort_order?: number;
}

// =========================================================
// CONFIRMED ORDER ITEM
// =========================================================
export interface ConfirmedOrderItem {
  id: number;
  product_id: number;
  product_name: string;
  product_code: string;
  variant_sku?: string | null;
  variant_attributes?: Record<string, string | number | null>;
  quantity: number;
  unit_price: number | string;
  shipping_charge_per_unit?: number | string;
  total_shipping_charge?: number | string;
  gst_rate?: number | string;
  cgst_rate?: number | string;
  sgst_rate?: number | string;
  igst_rate?: number | string;
  gst_amount: number | string;
  cgst_amount?: number | string;
  sgst_amount?: number | string;
  igst_amount?: number | string;
  line_total: number | string;
  delivery_status?: string;
  return_status?: string;
  product_image?: string | null;
  images?: ConfirmedOrderImage[];
  primary_image?: string | null;
}

// =========================================================
// CONFIRMED ORDER ADDRESS
// =========================================================
export interface ConfirmedOrderAddress {
  id: number;
  full_name?: string | null;
  name?: string | null;
  phone?: string | null;
  address_line_1?: string | null;
  address_line_2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  pincode?: string | null;
  country?: string | null;
  full_address?: string | null;
}

// =========================================================
// CONFIRMED ORDER USER
// =========================================================
export interface ConfirmedOrderUser {
  id: number;
  name: string | null;
  email: string;
  phone: string | null;
  is_distributor?: boolean;
}

// =========================================================
// CONFIRMED ORDER INVOICE
// =========================================================
export interface ConfirmedOrderInvoice {
  invoice_number: string;
  invoice_url: string;
  generated_at: string;
}

// =========================================================
// CONFIRMED ORDER TIMELINE
// =========================================================
export interface ConfirmedOrderTimeline {
  order_placed?: string | null;
  order_confirmed?: string | null;
  shipped_at?: string | null;
  delivered_at?: string | null;
}

// =========================================================
// CONFIRMED ORDER
// =========================================================
export interface ConfirmedOrder {
  order_id: number;
  order_reference: string;
  order_group_id?: string | null;
  status?: string | null;
  order_status?: string | null;
  order_type: string;
  checkout_type?: string | null;
  order_date?: string | null;
  created_at?: string | null;
  confirmed_date?: string | null;
  confirmed_at?: string | null;
  payment_gateway: string | null;
  gateway_transaction_id: string | null;
  amount_paid: number | string;
  payment_status?: string | null;
  subtotal: number | string;
  coupon_code?: string | null;
  coupon_discount?: number | string;
  total_gst: number | string;
  total_cgst?: number | string;
  total_sgst?: number | string;
  total_igst?: number | string;
  shipping_charge: number | string;
  coin_redeemed?: number | string;
  coin_redeemed_amount?: number | string;
  total_payable: number | string;
  tax_breakdown?: unknown[];
  items: ConfirmedOrderItem[];
  billing_address: ConfirmedOrderAddress;
  delivery_address: ConfirmedOrderAddress;
  user: ConfirmedOrderUser;
  invoice?: ConfirmedOrderInvoice | null;
  timeline?: ConfirmedOrderTimeline;
}

// =========================================================
// AGGREGATED SUMMARY
// =========================================================
export interface ConfirmedOrderAggregatedSummary {
  order_group_id: string;
  total_orders: number;
  order_references: string[];
  order_ids: number[];
  subtotal: number | string;
  total_gst: number | string;
  total_cgst: number | string;
  total_sgst: number | string;
  total_igst: number | string;
  shipping_charge: number | string;
  coupon_code: string | null;
  coupon_discount: number | string;
  coin_redeemed: number | string;
  coin_redeemed_amount: number | string;
  total_payable: number | string;
  amount_paid?: number | string;
  total_items: number;
}

// =========================================================
// CONFIRMED ORDER DATA
// =========================================================
export interface ConfirmedOrderData {
  is_grouped: boolean;
  order_group_id: string;
  aggregated_summary: ConfirmedOrderAggregatedSummary;
  orders: ConfirmedOrder[];
}

// =========================================================
// CONFIRMED ORDER RESPONSE
// =========================================================
export interface ConfirmedOrderResponse {
  success: boolean;
  data: ConfirmedOrderData;
  message?: string;
}

// =========================================================
// MANDATORY PRODUCT TYPES
// =========================================================
export interface MandatoryProductImage {
  id: number;
  product_id: number;
  image: string;
  sort_order: number;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
  image_url: string;
}

export interface MandatoryProductCategory {
  id: number;
  title: string;
  slug: string;
  description: string;
  image: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface MandatoryProductSubcategory {
  id: number;
  category_id: number;
  name: string;
  slug: string;
  image: string;
  status: boolean;
  created_at: string;
  updated_at: string;
}

export interface MandatoryProductBrand {
  id: number;
  category_id: number;
  title: string;
  status: number;
  discount_percentage: number;
  logo: string;
  banner: string;
  created_at: string;
  updated_at: string;
}

export interface MandatoryProductTaxCategory {
  id: number;
  name: string;
  rate: string;
  created_at: string;
  updated_at: string;
}

export interface MandatoryProduct {
  id: number;
  ignite_product_id: number | null;
  is_primary: number;
  product_code: string;
  parent_combo_id: number[];
  hsn_code: string | null;
  uom: string;
  name: string;
  slug: string;
  commission_value: string;
  description: string;
  specification: string;
  category_id: number;
  subcategory_id: number;
  brand_id: number;
  tax_category_id: number;
  retail_price: string;
  retail_mrp: string;
  retail_discount_type: string;
  retail_discount_value: string;
  distributor_price: string;
  distributor_mrp: string;
  distributor_discount_type: string;
  distributor_discount_value: string;
  stock_quantity: number;
  reserved_inventory: number;
  initial_stock: number;
  manual_stock_adjustment: number;
  reason_for_stock_adjustment: string | null;
  total_added_quantity: number;
  shipping_charge: string;
  low_stock_threshold: number;
  is_published: boolean;
  sale_type: string;
  is_trending: boolean;
  trending_sort_order: number;
  is_deal_of_the_day: boolean;
  is_best_seller: number;
  deal_of_the_day_starts_at: string | null;
  deal_of_the_day_ends_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  images: MandatoryProductImage[];
  category: MandatoryProductCategory;
  subcategory: MandatoryProductSubcategory;
  brand: MandatoryProductBrand;
  tax_category: MandatoryProductTaxCategory;
}

export interface MandatoryProductResponse {
  success: boolean;
  message: string;
  data: MandatoryProduct[];
}

// =========================================================
// HDFC PAYMENT API TYPES
// =========================================================
export type HdfcPaymentStatus =
  | "not_started"
  | "creating"
  | "active"
  | "unknown"
  | "pending"
  | "cancel_requested"
  | "paid"
  | "cancelled"
  | "failed";

export interface HdfcApiResult {
  success: boolean;
  order_id?: number;
  attempt_id?: number;
  payment_url?: string | null;
  can_resume?: boolean;
  resumed?: boolean;
  payment_status?: HdfcPaymentStatus;
  status?: HdfcPaymentStatus;
  gateway_status?: string;
  gateway_order_id?: string;
  message?: string;
  local_link_expires_at?: string | null;
  data?: HdfcApiResult;
}

// =========================================================
// HDFC ORDER ROUTE
// =========================================================
const hdfcOrderRoute = (orderId: number): string => {
  if (!Number.isSafeInteger(orderId) || orderId <= 0) {
    throw new Error("Valid numeric database order ID is required");
  }

  return `/payments/hdfc/orders/${orderId}`;
};

// =========================================================
// CHECKOUT API
// =========================================================
export const checkoutApi = baseApi.injectEndpoints({
  overrideExisting: true,

  endpoints: (builder) => ({
    // =====================================================
    // CHECKOUT SUMMARY
    // =====================================================
    getCheckoutSummary: builder.query<
      CheckoutSummaryResponse,
      CheckoutSummaryParams | void
    >({
      query: (params) => {
        const queryParams: Record<string, string | number> = {};

        if (params?.checkout_type) {
          queryParams.checkout_type = params.checkout_type;
        }

        if (params?.address_id !== undefined) {
          queryParams.address_id = params.address_id;
        }

        if (params?.coupon_code) {
          queryParams.coupon_code = params.coupon_code;
        }

        if (params?.coins !== undefined) {
          queryParams.coins = params.coins;
        }
        if (params?.redemption_id !== undefined && params?.redemption_id !== null) {
          queryParams.redemption_id = params.redemption_id;
        }

        if (params?.product_id !== undefined) {
          queryParams.product_id = params.product_id;
        }

        if (params?.quantity !== undefined) {
          queryParams.quantity = params.quantity;
        }

        return {
          url: "/checkout/summary",
          method: "GET",
          params: queryParams,
        };
      },
      providesTags: ["Cart"],
    }),

    // =====================================================
    // GET MANDATORY PRODUCT
    // GET: /api/mandatoryProduct
    // =====================================================
    getMandatoryProducts: builder.query<MandatoryProductResponse, void>({
      query: () => ({
        url: "/mandatoryProduct",
        method: "GET",
      }),
      providesTags: ["Cart"],
    }),

    // =====================================================
    // APPLY COINS
    // POST: /checkout/apply-coins
    // =====================================================
    applyCoins: builder.mutation<
      ApplyCoinsResponse,
      ApplyCoinsRequest
    >({
      query: (data) => ({
        url: "/checkout/apply-coins",
        method: "POST",
        body: {
          coins: data.coins,
          point_type: data.point_type,
        },
      }),
      invalidatesTags: ["Cart"],
    }),

    // =====================================================
    // UPDATE CV ALLOCATION
    // POST: /checkout/update-cv-allocation
    // =====================================================

    updateCVAllocation: builder.mutation<
      UpdateCVAllocationResponse,
      UpdateCVAllocationRequest
    >({
      query: (data) => {
        if (!Array.isArray(data?.allocations)) {
          throw new Error("allocations array is required");
        }

        if (!Array.isArray(data?.extra_tcs)) {
          throw new Error("extra_tcs array is required");
        }

        // EXISTING TC + EXTRA TC ALLOCATIONS
        const allocations: UpdateCVAllocationItem[] =
          data.allocations.map((item) => {
            const cv = Number(item.cv);

            if (!Number.isFinite(cv) || cv < 0) {
              throw new Error("Invalid CV allocation amount");
            }

            // EXISTING TC: ba_id
            if ("ba_id" in item) {
              const baId = String(item.ba_id ?? "").trim();

              if (!baId) {
                throw new Error("Valid ba_id is required");
              }

              return {
                ba_id: baId,
                cv,
              };
            }

            // EXTRA TC: extra_tc
            const extraTc = Number(item.extra_tc);

            if (!Number.isInteger(extraTc) || extraTc < 0) {
              throw new Error("Invalid extra_tc index");
            }

            return {
              extra_tc: extraTc,
              cv,
            };
          });

        // EXTRA TC PLACEMENTS
        const extraTcs: UpdateCVAllocationExtraTc[] =
          data.extra_tcs.map((item) => {
            const memberId = Number(item.placement_member_id);
            const side = Number(item.side);

            if (!Number.isInteger(memberId) || memberId <= 0) {
              throw new Error("Valid placement_member_id is required");
            }

            if (side !== 1 && side !== 2) {
              throw new Error("Side must be 1 (Left) or 2 (Right)");
            }

            return {
              placement_member_id: memberId,
              side: side as 1 | 2,
            };
          });

        const body: UpdateCVAllocationRequest = {
          allocations,
          extra_tcs: extraTcs,
        };

        console.log("CV ALLOCATION API PAYLOAD:", body);

        return {
          url: "/checkout/update-cv-allocation",
          method: "POST",
          body,
        };
      },

      invalidatesTags: ["Cart"],
    }),

    // =====================================================
    // PLACE ORDER
    // =====================================================
    placeOrder: builder.mutation<PlaceOrderResponse, PlaceOrderRequest>({
      query: (data) => {
        const checkoutType = data.checkout_type;

        if (checkoutType !== "cart" && checkoutType !== "buy_now") {
          throw new Error("Invalid checkout type");
        }

        const body: Record<string, unknown> = {
          checkout_type: checkoutType,
          address_id: data.address_id,
          grand_total: data.grand_total,
          payment_gateway: data.payment_gateway,
        };

        // Coins redemption ID
        if (data.redemption_id !== undefined) {
          body.redemption_id = data.redemption_id;
        }

        if (data.summary_data) {
          body.summary_data = data.summary_data;
        }

        if (checkoutType === "buy_now") {
          if (!data.product_id || !data.quantity) {
            throw new Error("Buy Now product details missing");
          }

          body.product_id = data.product_id;
          body.quantity = data.quantity;
        }

        console.log("ACTUAL ORDER API BODY:", body);

        return {
          url: "/checkout/place-order",
          method: "POST",
          body,
        };
      },
      invalidatesTags: ["Cart"],
    }),

    // =====================================================
    // CONFIRMED ORDER
    // =====================================================
    getConfirmedOrder: builder.query<ConfirmedOrderResponse, string>({
      query: (orderGroupId) => ({
        url: `/orders/confirmed/${encodeURIComponent(orderGroupId)}`,
        method: "GET",
      }),
    }),

    // =====================================================
    // HDFC SMARTGATEWAY — AUTHENTICATED ORDER APIs
    // =====================================================

    // INITIATE HDFC PAYMENT
    initiateHdfcPayment: builder.mutation<HdfcApiResult, number>({
      query: (orderId) => ({
        url: `${hdfcOrderRoute(orderId)}/initiate`,
        method: "POST",
      }),
    }),

    // CANCEL HDFC PAYMENT
    cancelHdfcPayment: builder.mutation<HdfcApiResult, number>({
      query: (orderId) => ({
        url: `${hdfcOrderRoute(orderId)}/cancel`,
        method: "POST",
      }),
    }),

    // GET HDFC PAYMENT STATUS
    getHdfcPaymentStatus: builder.query<HdfcApiResult, number>({
      query: (orderId) => ({
        url: `${hdfcOrderRoute(orderId)}/status`,
        method: "GET",
      }),
    }),
  }),
});

// =========================================================
// EXPORT HOOKS
// =========================================================
export const {
  useGetCheckoutSummaryQuery,
  useGetMandatoryProductsQuery,
  useApplyCoinsMutation,
  useUpdateCVAllocationMutation,
  usePlaceOrderMutation,
  useGetConfirmedOrderQuery,
  useInitiateHdfcPaymentMutation,
  useCancelHdfcPaymentMutation,
  useGetHdfcPaymentStatusQuery,
  useLazyGetHdfcPaymentStatusQuery,
} = checkoutApi;