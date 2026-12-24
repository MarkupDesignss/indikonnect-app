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

// Password recovery is shared by existing and migrated distributor accounts.
// The backend must issue a short-lived, single-use token after OTP verification.
export type SecureVerifyResetOTPResponse = VerifyResetOTPResponse & {
  reset_token?: string;
  expires_in?: number;
  data?: {
    reset_token?: string;
    expires_in?: number;
  };
};

export type SecureResetPasswordRequest = ResetPasswordRequest & {
  reset_token: string;
};

// Multipart contract for Step 3. OTP fields are only used if the server requires them.
export interface Step3AadhaarUploadRequest {
  phone: string;
  encrypted_aadhaar: string;
  aadhaar_consent: 0 | 1 | "0" | "1" | boolean;
  adhar_doc: File;
  reference_id?: string | number;
  otp?: string | number;
}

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

// Step 2 APIs expect the verified Indian mobile number with +91,
// matching the phone format saved by distributor registration.
// Idempotent: normalizing an already-normalized number keeps it unchanged.
export function normalizeSponsorPhone(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (!raw || !/^\+?[\d\s()-]+$/.test(raw)) return "";

  const compact = raw.replace(/[\s()-]/g, "");
  if (/^\+91\d{10}$/.test(compact)) return compact;
  if (/^91\d{10}$/.test(compact)) return `+${compact}`;
  if (/^0\d{10}$/.test(compact)) return `+91${compact.slice(1)}`;
  if (/^\d{10}$/.test(compact)) return `+91${compact}`;
  return "";
}

export interface VerifySponsorRequest {
  phone: string;
  sponsor_id: string;
}

export interface VerifiedSponsor {
  fullname_masked?: string | null;
  sponsor_id?: string;
  distributor_id?: string;
  sponsor_name?: string | null;
  distributor_name?: string | null;
  encrypted_name?: string | null;
  encrypted_sponsor_name?: string | null;
  masked_name?: string | null;
  masked_sponsor_name?: string | null;
  name?: string | null;
  full_name?: string | null;
  expansion_token?: string;
  placement_access_token?: string;
}

export interface VerifySponsorResponse extends VerifiedSponsor {
  status?: boolean | string;
  success?: boolean;
  message?: string;
  data?: VerifiedSponsor;
}

export interface VerifyPlacementRequest {
  phone: string;
  sponsor_id: string;
  preferred_placement_ba_id: string;
  ba_id?: string;
  expansion_token?: string;
  placement_access_token?: string;
}

export interface VerifiedPlacement {
  // Sponsor's masked name, not the preferred placement distributor's name.
  fullname_masked?: string | null;
  sponsor_id: string;
  preferred_placement_ba_id: string;
  // Name of the verified preferred placement distributor.
  distributor_name: string | null;
  encrypted_name?: string | null;
  masked_name?: string | null;
  preferred_placement_name?: string | null;
  is_in_sponsor_network?: boolean;
  placement_availability?: string;
  tracking_centres: TrackingCentre[];
}

export interface VerifyPlacementResponse {
  status: boolean;
  message: string;
  retryable?: boolean;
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

// Existing BA (migration): same step2-sponsor endpoint, no placement fields.
export interface Step2ExistingBaRequest {
  phone: string;
  ba_id: string;
}

export type Step2ExistingBaResponse = Step2PlacementResponse & {
  next_step?: number | string;
  // Can be null/false until registration is completed. Do not block on these.
  distributor_id?: string | null;
  ba_linked?: boolean;
};

// Prefer the registration session token; never hardcode a token.
// Keep the current registration session isolated to this browser tab.
// Registration credentials are stored only in this tab, never in localStorage.
const REGISTRATION_TOKEN_KEY = "distributor_temp_token";

export interface InitiateDigiLockerRequest {
  phone: string;
  consent: boolean;
  restart?: boolean;
}

export type DigiLockerResult = {
  status: boolean;
  state?:
    | "created"
    | "pending"
    | "verified"
    | "failed"
    | "expired"
    | "superseded"
    | "pending_review";
  session_id?: string;
  authorization_url?: string;
  expires_at?: string;
  retry_after?: number;
  aadhaar_verified?: boolean;
  pan_verified?: boolean;
  next_step?: number;
  code?: string;
  message?: string;
  document_checks_passed?: boolean;
  document_ownership_approved?: boolean;
};

export function saveRegistrationToken(token: string): void {
  if (typeof window === "undefined" || !token.trim()) return;
  sessionStorage.setItem(REGISTRATION_TOKEN_KEY, token.trim());
  localStorage.removeItem(REGISTRATION_TOKEN_KEY);
}

export function clearRegistrationToken(expectedToken?: string): void {
  if (typeof window === "undefined") return;
  // An older request must never clear a newer authenticated session.
  if (expectedToken !== undefined && getRegistrationToken() !== expectedToken)
    return;
  sessionStorage.removeItem(REGISTRATION_TOKEN_KEY);
  sessionStorage.removeItem("distributor_placement_access_token");
  localStorage.removeItem(REGISTRATION_TOKEN_KEY);
  localStorage.removeItem("temp_token");
}

export function getRegistrationToken(): string {
  if (typeof window === "undefined") return "";
  return (sessionStorage.getItem(REGISTRATION_TOKEN_KEY) || "").trim();
}

// Manual application actions use multipart requests; keep verified JSON mutations unchanged.
export const manualKycEndpoints = {
  status: "/distributor/step3-aadhaar",
  submit: "/distributor/step3-aadhaar",
  save_pending_bank: "/distributor/step5-bank",
  save_pending_bank_proof: "/distributor/step5-bank",
  save_pending_location: "/distributor/step6-location",
  submit_application: "/distributor/step7-submit",
} as const;

function registrationHeaders(
  token = getRegistrationToken(),
): Record<string, string> {
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(token ? { "X-Registration-Token": token } : {}),
  };
}

// Short-lived token for authenticated placement tree access.
function rememberPlacementAccess(
  response: VerifyOTPResponse,
): VerifyOTPResponse {
  if (typeof window !== "undefined") {
    const result = response as VerifyOTPResponse & {
      placement_access_token?: string;
      status?: boolean;
    };
    if (
      result.status === true &&
      typeof result.placement_access_token === "string" &&
      result.placement_access_token.length === 64
    ) {
      sessionStorage.setItem(
        "distributor_placement_access_token",
        result.placement_access_token,
      );
    }
  }
  return response;
}

function getPlacementAccess(): string {
  return typeof window === "undefined"
    ? ""
    : sessionStorage.getItem("distributor_placement_access_token") || "";
}

// Readiness is a server hint. Only the protected Step 7 POST can register.
export type RegistrationReadinessResponse = GetStepDataResponse & {
  can_submit_registration?: boolean;
  document_review_status?: string;
  registration_blocker?: string | null;
};
export type RegistrationFinalSubmitResponse = Step7SubmitResponse & {
  can_login?: boolean;
  admin_approval_required?: boolean;
  user?: NonNullable<Step7SubmitResponse["user"]> & {
    registration_step?: number;
  };
};

// =====================================================
// DISTRIBUTOR APP CHECK
// =====================================================

const isDistributorApp = (): boolean => {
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

    // Authenticated resume of a previously completed personal-information step.
    // No new backend route is required; public check-status remains metadata-only.
    resumeRegistration: builder.mutation<
      {
        status: boolean;
        temp_token?: string;
        expires_in?: number;
        current_step?: number;
        next_step?: number;
        message?: string;
        code?: string;
      },
      { email: string; password: string }
    >({
      query: ({ email, password }) => ({
        url: "/distributor/check-status",
        method: "POST",
        body: { email: email.trim().toLowerCase(), password },
        cache: "no-store",
      }),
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

    getStepData: builder.query<
      RegistrationReadinessResponse,
      GetStepDataRequest
    >({
      keepUnusedDataFor: 0,
      query: ({ step, phone }) => ({
        url: `/distributor/step-data/${step}/${encodeURIComponent(phone)}`,
        method: "GET",
        headers: registrationHeaders(),
        cache: "no-store",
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
      transformResponse: (response: VerifyOTPResponse) =>
        rememberPlacementAccess(response),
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
      transformResponse: (response: VerifyOTPResponse) =>
        rememberPlacementAccess(response),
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
      invalidatesTags: [
        ...stepChainTags(1),
        DISTRIBUTOR_TAGS.PERSONAL,
        DISTRIBUTOR_TAGS.CHECK_STATUS,
      ],
    }),

    // =================================================
    // STEP 2 - SPONSOR
    // =================================================

    // Step 2.1 — verify sponsor independently before choosing placement.
    verifySponsor: builder.mutation<
      VerifySponsorResponse,
      VerifySponsorRequest
    >({
      query: (data) => ({
        url: "/distributor/verify-sponsor",
        method: "POST",
        headers: registrationHeaders(),
        body: {
          phone: normalizeSponsorPhone(data.phone),
          sponsor_id: data.sponsor_id.trim(),
        },
      }),
    }),

    // Step 2.2 — verify placement and read available tracking centres and sides.
    // Verification does not save registration or invalidate completed steps.
    verifyDistributorPlacement: builder.mutation<
      VerifyPlacementResponse,
      VerifyPlacementRequest
    >({
      query: (data) => {
        const placementToken =
          data.placement_access_token || getPlacementAccess();
        return {
          url: "/distributor/verify-placement",
          method: "POST",
          headers: registrationHeaders(),
          body: {
            phone: normalizeSponsorPhone(data.phone),
            sponsor_id: data.sponsor_id.trim(),
            preferred_placement_ba_id: data.preferred_placement_ba_id,
            ...(data.ba_id ? { ba_id: data.ba_id } : {}),
            ...(data.expansion_token
              ? { expansion_token: data.expansion_token }
              : {}),
            ...(placementToken
              ? { placement_access_token: placementToken }
              : {}),
          },
        };
      },
    }),

    // Continue button: save the verified placement and complete Step 2.
    step2Sponsor: builder.mutation<
      Step2PlacementResponse,
      Step2PlacementRequest
    >({
      query: (data) => ({
        url: "/distributor/step2-sponsor",
        method: "POST",
        headers: registrationHeaders(),
        body: {
          phone: normalizeSponsorPhone(data.phone),
          sponsor_id: data.sponsor_id,
          preferred_placement_ba_id: data.preferred_placement_ba_id,
          placement_tracking_centre: data.placement_tracking_centre,
          placement_leg: data.placement_leg,
        },
      }),
      invalidatesTags: (result, error) =>
        !error &&
        (result?.status === true ||
          result?.status === "success" ||
          result?.success === true)
          ? [...stepChainTags(2), DISTRIBUTOR_TAGS.SPONSOR]
          : [],
    }),

    // =================================================
    // STEP 2 - EXISTING BA
    // =================================================

    // Completes Step 2 for an existing BA. The server must check BA ID ownership.
    step2ExistingBa: builder.mutation<
      Step2ExistingBaResponse,
      Step2ExistingBaRequest
    >({
      query: (data) => ({
        url: "/distributor/step2-sponsor",
        method: "POST",
        headers: registrationHeaders(),
        body: {
          phone: normalizeSponsorPhone(data.phone),
          temp_token: getRegistrationToken(),
          ba_id: data.ba_id.trim(),
          registration_type: "migration",
          is_existing_ba: true,
        },
      }),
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

    initiateDigiLocker: builder.mutation<
      DigiLockerResult,
      InitiateDigiLockerRequest
    >({
      query: (body) => ({
        url: "/distributor/kyc/digilocker/initiate",
        method: "POST",
        headers: registrationHeaders(),
        body,
        cache: "no-store",
      }),
    }),
    completeDigiLocker: builder.mutation<
      DigiLockerResult,
      { phone: string; session_id: string }
    >({
      query: (body) => ({
        url: "/distributor/kyc/digilocker/complete",
        method: "POST",
        headers: registrationHeaders(),
        body,
        cache: "no-store",
      }),
      invalidatesTags: (result) =>
        result?.status === true && result.state === "verified"
          ? stepChainTags(3)
          : [],
    }),
    step3Aadhaar: builder.mutation<
      Step3AadhaarResponse,
      Step3AadhaarUploadRequest
    >({
      query: (data) => {
        const body = new FormData();
        body.append("phone", data.phone.trim());
        body.append("encrypted_aadhaar", data.encrypted_aadhaar);
        body.append(
          "aadhaar_consent",
          data.aadhaar_consent === true || String(data.aadhaar_consent) === "1"
            ? "1"
            : "0",
        );
        body.append("adhar_doc", data.adhar_doc, data.adhar_doc.name);
        if (data.reference_id != null)
          body.append("reference_id", String(data.reference_id));
        if (data.otp != null) body.append("otp", String(data.otp));

        // The browser must generate the multipart boundary itself.
        const headers = registrationHeaders();
        delete headers["Content-Type"];
        return {
          url: "/distributor/step3-aadhaar",
          method: "POST",
          headers,
          body,
        };
      },
      invalidatesTags: (result, error) =>
        !error && result?.status === true
          ? [
              ...stepChainTags(3),
              DISTRIBUTOR_TAGS.AADHAAR,
              DISTRIBUTOR_TAGS.CHECK_STATUS,
            ]
          : [],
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

        return {
          url: "/distributor/step4-pan",
          method: "POST",
          headers: registrationHeaders(),
          body,
        };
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
        headers: registrationHeaders(),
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
        headers: registrationHeaders(),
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

    step7Submit: builder.mutation<
      RegistrationFinalSubmitResponse,
      Step7SubmitRequest
    >({
      query: (data) => ({
        url: "/distributor/step7-submit",
        method: "POST",
        headers: registrationHeaders(),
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
      ForgotPasswordRequest & { distributor_id?: string }
    >({
      query: (data) => ({
        url: "/distributor/forgot-password",
        method: "POST",
        body: {
          email: data.email.trim(),
          ...(data.distributor_id
            ? { distributor_id: data.distributor_id }
            : {}),
        },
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
      SecureVerifyResetOTPResponse,
      VerifyResetOTPRequest & { distributor_id?: string }
    >({
      query: (data) => ({
        url: "/distributor/verify-reset-otp",
        method: "POST",
        body: {
          email: data.email.trim(),
          otp: data.otp,
          ...(data.distributor_id
            ? { distributor_id: data.distributor_id }
            : {}),
        },
      }),
      invalidatesTags: [],
    }),

    // =================================================
    // RESET PASSWORD
    // =================================================

    resetPassword: builder.mutation<
      ResetPasswordResponse,
      SecureResetPasswordRequest & { distributor_id?: string }
    >({
      query: (data) => ({
        url: "/distributor/reset-password",
        method: "POST",
        body: {
          email: data.email.trim(),
          ...(data.distributor_id
            ? { distributor_id: data.distributor_id }
            : {}),
          reset_token: data.reset_token,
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
  useResumeRegistrationMutation,
  useCheckDistributorMutation,
  useDistributorLoginMutation,
  useGetStepDataQuery,
  useLazyGetStepDataQuery,
  useDistributorsendOTPMutation,
  useVerifyPhoneOTPMutation,
  useVerifyEmailOTPMutation,
  useStep1PersonalMutation,
  useVerifySponsorMutation,
  useVerifyDistributorPlacementMutation,
  useStep2SponsorMutation,
  useStep2ExistingBaMutation,
  useInitiateDigiLockerMutation,
  useCompleteDigiLockerMutation,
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
