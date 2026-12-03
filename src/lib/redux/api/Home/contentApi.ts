import { baseApi } from "@/lib/redux/api/baseApi";

import type {
  ContentResponse,
  ReelsResponse,
  TrendingProductsResponse,
  FooterResponse,
  TopDiscountedProductsResponse,
  StatsResponse,
  GrowthStepsResponse,
  ProductSectionsResponse,
} from "@/lib/redux/api/Home/contentTypes";

export const contentApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getContents: builder.query<ContentResponse, void>({
      query: () => ({ url: "/contents", method: "GET" }),
      providesTags: ["Category"],
    }),

    getDealOfTheDayProducts: builder.query<ContentResponse, void>({
      query: () => ({ url: "/products-deal-of-the-day", method: "GET" }),
      providesTags: ["Category"],
    }),

    getReels: builder.query<ReelsResponse, void>({
      query: () => ({ url: "/reels", method: "GET" }),
      providesTags: ["Category"],
    }),

    getTrendingProducts: builder.query<TrendingProductsResponse, void>({
      query: () => ({ url: "/products/trending", method: "GET" }),
      providesTags: ["Category"],
    }),

    getTopDiscountedProducts: builder.query<
      TopDiscountedProductsResponse,
      void
    >({
      query: () => ({ url: "/products-top-discounted", method: "GET" }),
      providesTags: ["Category"],
    }),

    getFooter: builder.query<FooterResponse, void>({
      query: () => ({ url: "/footer", method: "GET" }),
      providesTags: ["Category"],
    }),

    getStats: builder.query<StatsResponse, void>({
      query: () => ({ url: "/stats", method: "GET" }),
      providesTags: ["Category"],
    }),

    getGrowthSteps: builder.query<GrowthStepsResponse, void>({
      query: () => ({ url: "/growth-steps", method: "GET" }),
      providesTags: ["Category"],
    }),

    // Product Sections — user_id optional (guest fallback)
    getProductSections: builder.query<
      ProductSectionsResponse,
      { user_id?: string | number } | void
    >({
      query: (args) => ({
        url: "/product-sections",
        method: "GET",
        params: args?.user_id ? { user_id: args.user_id } : undefined,
      }),
      providesTags: ["Category"],
    }),
  }),
});

export const {
  useGetContentsQuery,
  useGetDealOfTheDayProductsQuery,
  useGetReelsQuery,
  useGetTrendingProductsQuery,
  useGetTopDiscountedProductsQuery,
  useGetFooterQuery,
  useGetStatsQuery,
  useGetGrowthStepsQuery,
  useGetProductSectionsQuery,
} = contentApi;

export default contentApi;