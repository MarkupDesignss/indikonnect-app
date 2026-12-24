import { baseApi } from "@/lib/redux/api/baseApi";

export type ReKycStatus = {
  status: boolean;
  required: boolean;
  step: "identity" | "bank" | "done";
  full_name: string;
  has_date_of_birth: boolean;
};

export type ReKycBankInput = {
  bank_ifsc: string;
  account_number: string;
  confirm_account_number: string;
  bank_name: string;
  branch_name: string;
  account_type: "savings" | "current";
};

export const rekycApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // The argument only keeps one login's cached answer apart from another's; it is not sent.
    reKycStatus: builder.query<ReKycStatus, string>({
      query: () => "/distributor/rekyc/status",
    }),
    reKycStart: builder.mutation<{ session_id: string; authorization_url: string }, { restart: boolean }>({
      query: ({ restart }) => ({
        url: "/distributor/rekyc/digilocker/start",
        method: "POST",
        body: { consent: 1, restart: restart ? 1 : 0 },
      }),
    }),
    reKycComplete: builder.mutation<{ state: "pending" | "verified" }, string>({
      query: (sessionId) => ({
        url: "/distributor/rekyc/digilocker/complete",
        method: "POST",
        body: { session_id: sessionId },
      }),
    }),
    reKycBank: builder.mutation<{ state: "verified" }, ReKycBankInput>({
      query: (body) => ({ url: "/distributor/rekyc/bank", method: "POST", body }),
    }),
  }),
});

export const {
  useReKycStatusQuery,
  useReKycStartMutation,
  useReKycCompleteMutation,
  useReKycBankMutation,
} = rekycApi;
