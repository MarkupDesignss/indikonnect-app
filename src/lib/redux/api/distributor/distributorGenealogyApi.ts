import { baseApi } from "@/lib/redux/api/baseApi";

export interface GenealogyMember {
  member_id: number;
  ba_id: string;
  unilevel_parent_id: number | null;
  unilevel_parent_ba_id: string | null;
  binary_parent_id: number | null;
  binary_parent_ba_id: string | null;
  binary_side: number | null;
  cv_left: string;
  cv_right: string;
  floating_cv_left: string;
  floating_cv_right: string;
  total_cv_left: string;
  total_cv_right: string;
  level: number;
  far_left_id: number | null;
  far_left_ba_id: string | null;
  far_right_id: number | null;
  far_right_ba_id: string | null;
  full_name?: string | null;
  display_ba_id?: string | null;
  tc_label?: string | null;
  tc_sequence?: number | string | null;
  global_level?: number | null;
  can_expand?: boolean;
  expansion_token?: string | null;
}

export interface DistributorGenealogyData {
  root: GenealogyMember;
  rows: GenealogyMember[];
  left_volume: string;
  right_volume: string;
  weaker_leg: string;
  depth: number;
  total_nodes: number;
  cv_settled_left: string;
  cv_settled_right: string;
  cv_floating_left: string;
  cv_floating_right: string;
}

export interface DistributorGenealogyResponse {
  success: boolean;
  message?: string;
  data: DistributorGenealogyData;
}

export interface ExpandDistributorGenealogyRequest {
  ba_id: string;
  depth: number;
  expansion_token: string;
}

// Expansion may omit the aggregate volume fields present in the initial GET.
export interface ExpandDistributorGenealogyResponse {
  success: boolean;
  message?: string;
  data: {
    root?: GenealogyMember;
    rows: GenealogyMember[];
    depth?: number;
    total_nodes?: number;
  };
}

export interface DistributorBinarySearchRequest {
  query: string;
}

export interface DistributorBinarySearchPathNode {
  ba_id: string | null;
  member_id: number;
  binary_side: number | null;
  global_level: number | null;
}

export interface DistributorBinarySearchResponse {
  success: boolean;
  found: boolean;
  search_complete: boolean;
  message?: string;
  matched_by?: "ba_id" | "name" | string | null;
  global_level?: number | null;
  data: GenealogyMember[];
  path?: DistributorBinarySearchPathNode[];
  total: number;
  next_cursor?: string | null;
}

export interface GenealogyReferral {
  member_id: number;
  ba_id: string;
  unilevel_parent_id: number | null;
  unilevel_parent_ba_id: string | null;
  binary_parent_id: number | null;
  binary_parent_ba_id: string | null;
  binary_side: number | null;
  cv_left: string;
  cv_right: string;
  floating_cv_left: string;
  floating_cv_right: string;
  total_cv_left: string;
  total_cv_right: string;
  level: number;
  name: string | null;
  joined_at: string | null;
}

export interface DistributorReferralsResponse {
  success: boolean;
  message?: string;
  data: GenealogyReferral[];
  total: number;
}

export const distributorGenealogyApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDistributorGenealogyTree: builder.query<
      DistributorGenealogyResponse,
      void
    >({
      query: () => ({
        url: "/distributor/genealogy/tree",
        method: "GET",
      }),
    }),
    expandDistributorGenealogyTree: builder.mutation<
      ExpandDistributorGenealogyResponse,
      ExpandDistributorGenealogyRequest
    >({
      query: (body) => ({
        url: "/distributor/genealogy/tree/expand",
        method: "POST",
        body,
      }),
    }),
    searchDistributorBinaryTree: builder.query<
      DistributorBinarySearchResponse,
      DistributorBinarySearchRequest
    >({
      query: ({ query }) => ({
        url: "/distributor/genealogy/binary-search",
        method: "GET",
        params: { query: query.trim() },
      }),
      keepUnusedDataFor: 0,
    }),
    getDistributorMyReferrals: builder.query<
      DistributorReferralsResponse,
      void
    >({
      query: () => ({
        url: "/distributor/genealogy/my-referrals",
        method: "GET",
      }),
    }),
  }),
});

export const {
  useGetDistributorGenealogyTreeQuery,
  useExpandDistributorGenealogyTreeMutation,
  useSearchDistributorBinaryTreeQuery,
  useLazySearchDistributorBinaryTreeQuery,
  useGetDistributorMyReferralsQuery,
} = distributorGenealogyApi;

export default distributorGenealogyApi;
