// src/lib/redux/api/distributor/distributorauthApis.ts

"use client";

import { baseApi, TokenManager } from "@/lib/redux/api/baseApi";
import { getAppType } from "@/lib/appConfig";

import {
  DistributorCheckStatusRequest,
  DistributorCheckStatusResponse,
  SendOTPRequest,
  SendOTPResponse,
  VerifyEmailOTPRequest,
  VerifyPhoneOTPRequest,
  Step1PersonalRequest,
  Step1PersonalResponse,
  DistributorLoginRequest,
  DistributorLoginResponse,
  VerifyOTPResponse,
  Step2SponsorResponse,
  Step3AadhaarRequest,
  Step3AadhaarResponse,
  Step4PANRequest,
  Step4PANResponse,
  Step5BankRequest,
  Step5BankResponse,
  Step6LocationRequest,
  Step6LocationResponse,
  Step7SubmitRequest,
  Step7SubmitResponse,
  GetStepDataRequest,
  GetStepDataResponse,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
  VerifyResetOTPRequest,
  VerifyResetOTPResponse,
  ResetPasswordRequest,
  ResetPasswordResponse,
  CheckDistributorRequest,
  CheckDistributorResponse,
  CorrectionRequest,
  CorrectionResponse,
} from "@/lib/redux/api/distributor/authtype";

export interface PlacementSide {
  label: string;
  value: string;
  side: number;
}

export interface TrackingCentre {
  label: string;
  value: string;
  ba_id: string;
  placement_sides: PlacementSide[];
}

export interface VerifyPlacementRequest {
  phone: string;
  sponsor_id: string;
  preferred_placement_ba_id: string;
}

export interface VerifiedPlacement {
  sponsor_id: string;
  preferred_placement_ba_id: string;
  distributor_name: string | null;
  tracking_centres: TrackingCentre[];
}

export interface VerifyPlacementResponse {
  status: boolean;
  message: string;
  data?: VerifiedPlacement;
}

export interface Step2PlacementRequest extends VerifyPlacementRequest {
  placement_tracking_centre: string;
  placement_leg: string;
}

// Keep the original Step 2 response fields and support the placement API status.
export type Step2PlacementResponse = Omit<
  Step2SponsorResponse,
  "status" | "success" | "message"
> & {
  status?: boolean | string;
  success?: boolean;
  message?: string;
};

// Registration token shared across OTP, Step 1 and Step 2.
export function getRegistrationToken(): string {
  if (typeof window === "undefined") return "";
  return (
    [
      "distributor_temp_token",
      "distributor_registration_token",
      "temp_token",
      "registration_token",
    ]
      .map((key) => localStorage.getItem(key)?.trim() || "")
      .find(Boolean) || ""
  );
}

function registrationHeaders(): Record<string, string> {
  const token = getRegistrationToken();
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(token ? { "X-Registration-Token": token } : {}),
  };
}

// Capture a token issued by an earlier registration endpoint. If no new
// token is returned, retain the existing token instead of clearing it.
function rememberRegistrationToken(response: unknown, meta?: unknown): void {
  if (
    typeof window === "undefined" ||
    !response ||
    typeof response !== "object"
  )
    return;
  const body = response as Record<string, unknown>;
  if (
    body.status === false ||
    body.success === false ||
    body.status === "error" ||
    body.status === "failed"
  )
    return;
  const nested =
    body.data && typeof body.data === "object"
      ? (body.data as Record<string, unknown>)
      : {};
  const headers = (
    meta as
      | { response?: { headers?: { get(name: string): string | null } } }
      | undefined
  )?.response?.headers;
  const candidates = [
    headers?.get("X-Registration-Token"),
    body.registration_token,
    nested.registration_token,
    body.temp_token,
    nested.temp_token,
    body.token,
    nested.token,
  ];
  const token = candidates.find(
    (value): value is string => typeof value === "string" && !!value.trim(),
  );
  if (token) localStorage.setItem("distributor_temp_token", token.trim());
}

// =====================================================
// DISTRIBUTOR APP CHECK
// =====================================================

const isDistributorApp = (): boolean => {
  if (typeof window === "undefined") return true;
  return getAppType() === "distributor";
};

// =====================================================
// DISTRIBUTOR TAGS
// =====================================================

export const DISTRIBUTOR_TAGS = {
  CHECK_STATUS: "DistributorCheckStatus",
  CHECK_DISTRIBUTOR: "DistributorCheckDistributor",
  STEP_DATA: "DistributorStepData",
  PERSONAL: "DistributorPersonal",
  SPONSOR: "DistributorSponsor",
  AADHAAR: "DistributorAadhaar",
  PAN: "DistributorPAN",
  BANK: "DistributorBank",
  LOCATION: "DistributorLocation",
  SUBMIT: "DistributorSubmit",
  FORGOT_PASSWORD: "ForgotPassword",
  RESET_PASSWORD: "ResetPassword",
  CORRECTION: "Correction",
} as const;

// =====================================================
// HELPER: Build tags for step-data invalidation
// =====================================================

const stepChainTags = (startStep: number) => {
  const tags: { type: typeof DISTRIBUTOR_TAGS.STEP_DATA; id: string }[] = [];
  for (let i = startStep; i <= 7; i++) {
    tags.push({ type: DISTRIBUTOR_TAGS.STEP_DATA, id: String(i) });
  }
  return tags;
};

// =====================================================
// DISTRIBUTOR AUTH API
// =====================================================

export const distributorAuthApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // =================================================
    // DISTRIBUTOR CHECK STATUS
    // =================================================

    distributorCheckStatus: builder.mutation<
      DistributorCheckStatusResponse,
      DistributorCheckStatusRequest
    >({
      query: (data) => ({
        url: "/distributor/check-status",
        method: "POST",
        body: { email: data.email },
      }),
      invalidatesTags: [
        DISTRIBUTOR_TAGS.CHECK_STATUS,
        DISTRIBUTOR_TAGS.CHECK_DISTRIBUTOR,
      ],
    }),

    // =================================================
    // CHECK DISTRIBUTOR
    // =================================================

    checkDistributor: builder.mutation<
      CheckDistributorResponse,
      CheckDistributorRequest
    >({
      query: (data) => ({
        url: "/distributor/check-distributor",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: { distributor_id: data.distributor_id },
      }),
      invalidatesTags: [DISTRIBUTOR_TAGS.CHECK_DISTRIBUTOR],
    }),

    // =================================================
    // GET STEP DATA
    // =================================================

    getStepData: builder.query<GetStepDataResponse, GetStepDataRequest>({
      query: ({ step, phone }) => ({
        url: `/distributor/step-data/${step}/${phone}`,
        method: "GET",
      }),
      providesTags: (_result, _error, { step }) => [
        { type: DISTRIBUTOR_TAGS.STEP_DATA, id: String(step) },
      ],
    }),

    // =================================================
    // DISTRIBUTOR LOGIN
    // =================================================

    distributorLogin: builder.mutation<
      DistributorLoginResponse,
      DistributorLoginRequest
    >({
      query: (data) => {
        const loginValue = data.login.trim();
        const isEmail = loginValue.includes("@");

        return {
          url: "/distributor/login",
          method: "POST",
          body: {
            ...(isEmail
              ? { email: loginValue }
              : { distributor_id: loginValue }),
            password: data.password,
          },
        };
      },
      transformResponse: (response: DistributorLoginResponse) => {
        if (!response?.status) return response;
        if (!isDistributorApp()) return response;

        const accessToken = response?.access_token || response?.token;
        const refreshToken = response?.refresh_token || "";

        if (accessToken) {
          TokenManager.setTokens(accessToken, refreshToken, "distributor");
        }

        const userData = response?.user_data || response?.user;
        if (userData) {
          TokenManager.setUserData(userData);
        }

        return response;
      },
      invalidatesTags: [
        DISTRIBUTOR_TAGS.CHECK_STATUS,
        DISTRIBUTOR_TAGS.STEP_DATA,
      ],
    }),

    // =================================================
    // SEND OTP
    // =================================================

    distributorsendOTP: builder.mutation<SendOTPResponse, SendOTPRequest>({
      query: (data) => {
        const requestBody: {
          type: SendOTPRequest["type"];
          email?: string;
          phone?: string;
          temp_token?: string;
        } = { type: data.type };

        if (data.type === "email") requestBody.email = data.email;
        if (data.type === "phone") requestBody.phone = data.phone;
        if (data.type === "both") {
          if (data.email) requestBody.email = data.email;
          if (data.phone) requestBody.phone = data.phone;
        }
        if (data.temp_token) requestBody.temp_token = data.temp_token;

        return {
          url: "/distributor/send-otp",
          method: "POST",
          body: requestBody,
        };
      },
      transformResponse: (response: SendOTPResponse, meta) => {
        rememberRegistrationToken(response, meta);
        return response;
      },
      invalidatesTags: [],
    }),

    // =================================================
    // VERIFY PHONE OTP
    // =================================================

    verifyPhoneOTP: builder.mutation<VerifyOTPResponse, VerifyPhoneOTPRequest>({
      query: (data) => {
        const requestBody: {
          phone: string;
          otp: string;
          temp_token?: string;
        } = { phone: data.phone, otp: String(data.otp) };

        if (data.temp_token) requestBody.temp_token = data.temp_token;

        return {
          url: "/distributor/verify-phone-otp",
          method: "POST",
          body: requestBody,
        };
      },
      transformResponse: (response: VerifyOTPResponse, meta) => {
        rememberRegistrationToken(response, meta);
        return response;
      },
      invalidatesTags: [
        DISTRIBUTOR_TAGS.CHECK_STATUS,
        DISTRIBUTOR_TAGS.CHECK_DISTRIBUTOR,
      ],
    }),

    // =================================================
    // VERIFY EMAIL OTP
    // =================================================

    verifyEmailOTP: builder.mutation<VerifyOTPResponse, VerifyEmailOTPRequest>({
      query: (data) => {
        const requestBody: {
          email: string;
          otp: string;
          temp_token?: string;
        } = { email: data.email, otp: String(data.otp) };

        if (data.temp_token) requestBody.temp_token = data.temp_token;

        return {
          url: "/distributor/verify-email-otp",
          method: "POST",
          body: requestBody,
        };
      },
      transformResponse: (response: VerifyOTPResponse, meta) => {
        rememberRegistrationToken(response, meta);
        return response;
      },
      invalidatesTags: [
        DISTRIBUTOR_TAGS.CHECK_STATUS,
        DISTRIBUTOR_TAGS.CHECK_DISTRIBUTOR,
      ],
    }),

    // =================================================
    // STEP 1 - PERSONAL
    // =================================================

    step1Personal: builder.mutation<
      Step1PersonalResponse,
      Step1PersonalRequest
    >({
      query: (data) => {
        const normalizedGst = (data.gst_in || "")
          .toString()
          .trim()
          .toUpperCase()
          .replace(/\s+/g, "");

        const body: Record<string, unknown> = {
          email: data.email,
          full_name: data.full_name,
          phone: data.phone,
          date_of_birth: data.date_of_birth,
          country: data.country || "India",
          terms_condition: data.terms_condition || "1",
          account_type: data.account_type || "distributor",
          gst_in: normalizedGst || "URP",
          company_name: (data.company_name || "").trim() || data.full_name,
        };

        if (data.password) {
          body.password = data.password;
          body.password_confirmation = data.password_confirmation;
        }

        return {
          url: "/distributor/step1-personal",
          method: "POST",
          headers: registrationHeaders(),
          body,
        };
      },
      transformResponse: (response: Step1PersonalResponse, meta) => {
        rememberRegistrationToken(response, meta);
        return response;
      },
      invalidatesTags: [
        ...stepChainTags(1),
        DISTRIBUTOR_TAGS.PERSONAL,
        DISTRIBUTOR_TAGS.CHECK_STATUS,
      ],
    }),

    // =================================================
    // STEP 2 - SPONSOR
    // =================================================

    // Verify button: read available tracking centres and placement sides.
    // Verification does not save registration or invalidate completed steps.
    verifyDistributorPlacement: builder.mutation<
      VerifyPlacementResponse,
      VerifyPlacementRequest
    >({
      query: (data) => ({
        url: "/distributor/verify-placement",
        method: "POST",
        headers: registrationHeaders(),
        body: {
          phone: data.phone,
          sponsor_id: data.sponsor_id,
          preferred_placement_ba_id: data.preferred_placement_ba_id,
        },
      }),
    }),

    // Continue button: save the verified placement and complete Step 2.
    step2Sponsor: builder.mutation<
      Step2PlacementResponse,
      Step2PlacementRequest
    >({
      queryFn: async (data, _api, _extraOptions, baseQuery) => {
        const headers = registrationHeaders();
        if (!headers["X-Registration-Token"]) {
          return {
            error: {
              status: "CUSTOM_ERROR" as const,
              error:
                "Registration token missing. Please verify your mobile or email again.",
            },
          };
        }
        const result = await baseQuery({
          url: "/distributor/step2-sponsor",
          method: "POST",
          headers,
          body: {
            phone: data.phone,
            sponsor_id: data.sponsor_id,
            preferred_placement_ba_id: data.preferred_placement_ba_id,
            placement_tracking_centre: data.placement_tracking_centre,
            placement_leg: data.placement_leg,
          },
        });
        if (result.error) return { error: result.error };
        return { data: result.data as Step2PlacementResponse };
      },
      invalidatesTags: (result, error) =>
        !error &&
        (result?.status === true ||
          result?.status === "success" ||
          result?.success === true)
          ? [...stepChainTags(2), DISTRIBUTOR_TAGS.SPONSOR]
          : [],
    }),

    // =================================================
    // STEP 3 - AADHAAR
    // =================================================

    step3Aadhaar: builder.mutation<Step3AadhaarResponse, Step3AadhaarRequest>({
      query: (data) => {
        const body: Record<string, unknown> = {
          phone: data.phone,
          encrypted_aadhaar: data.encrypted_aadhaar,
          aadhaar_consent: data.aadhaar_consent,
        };

        if (data.reference_id !== undefined && data.reference_id !== null) {
          body.reference_id = String(data.reference_id);
        }
        if (data.otp !== undefined && data.otp !== null) {
          body.otp = String(data.otp);
        }

        return { url: "/distributor/step3-aadhaar", method: "POST", body };
      },
      invalidatesTags: [
        ...stepChainTags(3),
        DISTRIBUTOR_TAGS.AADHAAR,
        DISTRIBUTOR_TAGS.CHECK_STATUS,
      ],
    }),

    // =================================================
    // STEP 4 - PAN
    // =================================================

    step4PAN: builder.mutation<Step4PANResponse, Step4PANRequest>({
      query: (data) => {
        const cleanPhone = String(data.phone || "").trim();
        const cleanPan = String(data.encrypted_pan || "")
          .trim()
          .toUpperCase();
        const cleanName = String(data.name_as_per_pan || "").trim();
        const cleanDOB = String(data.date_of_birth || "").trim();

        const body: Record<string, unknown> = {
          phone: cleanPhone,
          encrypted_pan: cleanPan,
          name_as_per_pan: cleanName,
          date_of_birth: cleanDOB,
        };

        if (data.aadhaar_number) {
          body.aadhaar_number = String(data.aadhaar_number).trim();
        }

        return { url: "/distributor/step4-pan", method: "POST", body };
      },
      invalidatesTags: [
        ...stepChainTags(4),
        DISTRIBUTOR_TAGS.PAN,
        DISTRIBUTOR_TAGS.BANK,
        DISTRIBUTOR_TAGS.SUBMIT,
        DISTRIBUTOR_TAGS.CHECK_STATUS,
      ],
    }),

    // =================================================
    // STEP 5 - BANK
    // =================================================

    step5Bank: builder.mutation<Step5BankResponse, Step5BankRequest>({
      query: (data) => ({
        url: "/distributor/step5-bank",
        method: "POST",
        body: {
          phone: data.phone,
          bank_holder_name: data.bank_holder_name,
          bank_name: data.bank_name,
          title: data.title,
          type_of_entity: data.type_of_entity,
          branch_name: data.branch_name,
          encrypted_bank_account: data.encrypted_bank_account,
          confirm_account_number: data.confirm_account_number,
          bank_ifsc: data.bank_ifsc,
          account_type: data.account_type,
          gst_in: data.gst_in,
          company_name: data.company_name,
        },
      }),
      invalidatesTags: [
        ...stepChainTags(5),
        DISTRIBUTOR_TAGS.BANK,
        DISTRIBUTOR_TAGS.CHECK_STATUS,
      ],
    }),

    // =================================================
    // STEP 6 - LOCATION
    // =================================================

    step6Location: builder.mutation<
      Step6LocationResponse,
      Step6LocationRequest
    >({
      query: (data) => ({
        url: "/distributor/step6-location",
        method: "POST",
        body: {
          phone: data.phone,
          location_consent: data.location_consent,
          latitude: data.latitude,
          longitude: data.longitude,
        },
      }),
      invalidatesTags: [...stepChainTags(6), DISTRIBUTOR_TAGS.LOCATION],
    }),

    // =================================================
    // STEP 7 - FINAL SUBMIT
    // ✅ FIXED: Sends accept_terms_text
    // =================================================

    step7Submit: builder.mutation<Step7SubmitResponse, Step7SubmitRequest>({
      query: (data) => ({
        url: "/distributor/step7-submit",
        method: "POST",
        body: {
          phone: data.phone,
          accept_terms: data.accept_terms,
          accept_agreement: data.accept_agreement,
          accept_code_of_conduct: data.accept_code_of_conduct,
          accept_terms_text: data.accept_terms_text || "",
        },
      }),
      invalidatesTags: [
        DISTRIBUTOR_TAGS.SUBMIT,
        DISTRIBUTOR_TAGS.CHECK_STATUS,
        DISTRIBUTOR_TAGS.CHECK_DISTRIBUTOR,
      ],
    }),

    // =================================================
    // FORGOT PASSWORD
    // =================================================

    forgotPassword: builder.mutation<
      ForgotPasswordResponse,
      ForgotPasswordRequest
    >({
      query: (data) => ({
        url: "/distributor/forgot-password",
        method: "POST",
        body: { email: data.email },
      }),
      invalidatesTags: [],
    }),

    // =================================================
    // REQUEST CORRECTION
    // =================================================

    requestCorrection: builder.mutation<CorrectionResponse, CorrectionRequest>({
      query: (data) => ({
        url: "/correction/request",
        method: "POST",
        body: data,
      }),
      invalidatesTags: [
        DISTRIBUTOR_TAGS.CORRECTION,
        ...stepChainTags(4),
        DISTRIBUTOR_TAGS.PAN,
        DISTRIBUTOR_TAGS.BANK,
        DISTRIBUTOR_TAGS.SUBMIT,
      ],
    }),

    // =================================================
    // VERIFY RESET OTP
    // =================================================

    verifyResetOTP: builder.mutation<
      VerifyResetOTPResponse,
      VerifyResetOTPRequest
    >({
      query: (data) => ({
        url: "/distributor/verify-reset-otp",
        method: "POST",
        body: { email: data.email, otp: data.otp },
      }),
      invalidatesTags: [],
    }),

    // =================================================
    // RESET PASSWORD
    // =================================================

    resetPassword: builder.mutation<
      ResetPasswordResponse,
      ResetPasswordRequest
    >({
      query: (data) => ({
        url: "/distributor/reset-password",
        method: "POST",
        body: {
          email: data.email,
          password: data.password,
          password_confirmation: data.password_confirmation,
        },
      }),
      invalidatesTags: [DISTRIBUTOR_TAGS.CHECK_STATUS],
    }),
  }),
});

// =====================================================
// EXPORT HOOKS
// =====================================================

export const {
  useDistributorCheckStatusMutation,
  useCheckDistributorMutation,
  useDistributorLoginMutation,
  useGetStepDataQuery,
  useLazyGetStepDataQuery,
  useDistributorsendOTPMutation,
  useVerifyPhoneOTPMutation,
  useVerifyEmailOTPMutation,
  useStep1PersonalMutation,
  useVerifyDistributorPlacementMutation,
  useStep2SponsorMutation,
  useStep3AadhaarMutation,
  useStep4PANMutation,
  useStep5BankMutation,
  useStep6LocationMutation,
  useStep7SubmitMutation,
  useForgotPasswordMutation,
  useVerifyResetOTPMutation,
  useResetPasswordMutation,
  useRequestCorrectionMutation,
} = distributorAuthApi;

export default distributorAuthApi;
