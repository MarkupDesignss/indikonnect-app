"use client";
import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  FileText,
  Loader2,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  UploadCloud,
  UserRound,
} from "lucide-react";
import type { StepProps } from "../../types";
import { AadhaarStep } from "./AadhaarStep";
import { LegalModal } from "@/features/distributor/shell/LegalModal";
import type { LegalType } from "@/features/distributor/shell/legalContent";
import { API_BASE_URL } from "@/lib/redux/api/baseApi";
import {
  getRegistrationToken,
  clearRegistrationToken,
  manualKycEndpoints,
  normalizeSponsorPhone,
} from "@/lib/redux/api/distributor/distributorauthApis";
import { isRegistrationProofError } from "../../resume";

const LOGIN_REDIRECT_URL = "https://distributor.indiekonnect.com/distributor/login/";

const KYC_FONT_FAMILY =
  "'Inter', 'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif";
const KYC_THEME = {
  gold: "#F9C744",
  goldDark: "#E6B33D",
  goldDeep: "#C9922A",
  navy: "#06101E",
  navySoft: "#0B1B2E",
};

const formatAadhaarDisplay = (raw: string) => {
  const digits = raw.replace(/\D/g, "").slice(0, 12);
  if (digits.length <= 4) return digits.length === 4 ? `${digits}-` : digits;
  if (digits.length <= 8) {
    const first = digits.slice(0, 4);
    const second = digits.slice(4);
    return digits.length === 8 ? `${first}-${second}-` : `${first}-${second}`;
  }
  return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}`;
};

const formatPanValue = (raw: string) => {
  const characters = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  let formatted = "";

  for (const character of characters) {
    const position = formatted.length;
    if (position < 5 && /^[A-Z]$/.test(character)) {
      formatted += character;
    } else if (position >= 5 && position < 9 && /^[0-9]$/.test(character)) {
      formatted += character;
    } else if (position === 9 && /^[A-Z]$/.test(character)) {
      formatted += character;
    }

    if (formatted.length === 10) break;
  }

  return formatted;
};

// End the browser registration session without touching unrelated app data.
const clearRegistrationSession = () => {
  if (typeof window === "undefined") return;
  clearRegistrationToken();
  const keysToRemove = [
    "distributor_verified_phone",
    "distributor_mobile",
    "distributor_application_data",
    "distributor_application_status",
    "distributor_registration_data",
    "distributor_step_data",
    "distributor_form_data",
    "distributor_current_step",
    "distributor_registration_step",
    "distributor_temp_data",
    "verified_phone",
    "phone_verified",
    "distributor_email",
    "verified_email",
    "email_verified",
    "temp_token",
    "distributor_check_status",
    "distributor_phone",
    "distributor_exists",
    "distributor_status",
    "user_data",
    "customer_otp",
    "customer_phone",
    "distributor_application",
    "distributor_phone_verified",
    "distributor_verified_email",
    "distributor_email_verified",
    "distributor_temp_token",
    "distributor_step_completed",
    "distributor_fresh_registration",
    "distributor_user_data",
    "registration_step",
    "registration_data",
    "registration_completed",

    "otp_timer",
    "otp_attempts",
    "otp_resend_timer",
    "distributor_accept_terms_text",
    "distributor_accept_refund_policy_text",
  ];

  for (const storage of [window.localStorage, window.sessionStorage]) {
    // Include registration-specific keys introduced by other wizard steps.
    const registrationKeys = Object.keys(storage).filter((key) =>
      /^(distributor_(registration|application|step|form|temp|verified|accept|otp|phone|mobile|email|current_step|fresh_registration)|registration_|otp_)/.test(key)
    );
    for (const key of new Set([...keysToRemove, ...registrationKeys])) {
      storage.removeItem(key);
    }
  }
};
const clearNavigationHistory = () => {
  clearRegistrationSession();
  window.location.replace(LOGIN_REDIRECT_URL);
};

class RegistrationSessionRequired extends Error { }

function validReviewImage(file: FormDataEntryValue | null): boolean {
  return (
    file instanceof File &&
    file.size > 0 &&
    file.size <= 1024 * 1024 &&
 ["image/jpeg", "image/png", "application/pdf"].includes(file.type)
  );
}

type KycSummary = {
  aadhaar_masked: string | null;
  pan_masked: string | null;
  aadhaar_photo_saved: boolean;
  pan_photo_saved: boolean;
  applicant_photo_saved: boolean;
  consented_at: string | null;
};
type ModeResult = {
  bank_proof_saved?: boolean;
  manual_application_stage?:
  "bank" | "location" | "review" | "submitted_for_review";
  application_completed?: boolean;
  application_submitted?: boolean;
  can_submit_registration?: boolean;
  can_login?: boolean;
  registration_completed?: boolean;
  code?: string;
  errors?: Record<string, unknown>;
  kyc_summary?: KycSummary | null;
  status?: boolean;
  mode?: "digilocker" | "manual_review";
  state?: "not_started" | "pending_review";
  message?: string;
  pending_application_submitted?: boolean;
  pending_application_submitted_at?: string;
  check_method?: string | null;
  check_scope?: string | null;
  aadhaar_duplicate_checked_at?: string | null;
  pan_duplicate_checked_at?: string | null;
  duplicate_checks_recorded?: boolean;
  bank_duplicate_checked_at?: string | null;
  location_saved_at?: string | null;
  bank_summary?: {
    bank_name: string;
    branch_name: string;
    account_type: string;
    bank_ifsc: string;
    account_last4: string;
    bank_holder_name?: string | null;
    title?: string | null;
    type_of_entity?: string | null;
    company_name?: string | null;
    gst_in?: string | null;
  } | null;
};
function isSubmittedForReview(value: ModeResult | null): boolean {
  return (
    value?.status === true &&
    value.mode === "manual_review" &&
    value.state === "pending_review" &&
    value.manual_application_stage === "submitted_for_review" &&
    value.application_completed === true &&
    (value.pending_application_submitted === true ||
      value.application_submitted === true) &&
    value.registration_completed === false &&
    value.can_submit_registration === false &&
    value.can_login === false
  );
}

async function requestManualKyc(
  phone: string,
  action:
    | "status"
    | "submit"
    | "save_pending_bank"
    | "save_pending_bank_proof"
    | "save_pending_location"
    | "submit_application",
  form?: FormData,
  signal?: AbortSignal,
): Promise<ModeResult> {
  const token = getRegistrationToken();
  if (!token || !phone)
    throw new RegistrationSessionRequired(
      "Your registration session has expired. Sign in again to continue.",
    );
  const body = form || new FormData();
  body.set("phone", phone);
  body.set("action", action);
  body.set("manual_application", "1");
  const response = await fetch(`${API_BASE_URL}${manualKycEndpoints[action]}`, {
    method: "POST",
    headers: { Accept: "application/json", "X-Registration-Token": token },
    cache: "no-store",
    credentials: "omit",
    body,
    signal,
  });
  const result: ModeResult = await response.json().catch(() => ({}));
  // Ignore results belonging to a session that changed while the request was pending.
  if (getRegistrationToken() !== token)
    throw new RegistrationSessionRequired(
      "Registration session changed. Sign in again to reload your saved application.",
    );
  if (!response.ok || result.status !== true) {
    if (isRegistrationProofError({ status: response.status, data: result }))
      throw new RegistrationSessionRequired(
        "Registration session expired or changed. Sign in again to continue your saved application.",
      );
    if (response.status === 422 && result.errors) {
      const fields: Record<string, string> = {
        bank_proof:
          "Upload a cancelled cheque or passbook image (JPEG/PNG, up to 1 MB).",
        masked_aadhaar_photo:
          "Upload a valid masked Aadhaar image (JPEG/PNG, up to 1 MB).",
        pan_photo: "Upload a valid PAN image (JPEG/PNG, up to 1 MB).",
        confirm_account_number: "The account numbers must match.",
        bank_ifsc: "Enter a valid IFSC.",
        company_name: "Enter the company name when providing GSTIN.",
      };
      const field = Object.keys(fields).find((key) =>
        Object.prototype.hasOwnProperty.call(result.errors, key),
      );
      if (field) throw new Error(fields[field]);
    }
    if (response.status === 409 || response.status === 422)
      throw new Error(
        "The submitted details could not be accepted. Check the information or contact support. Refresh to recover a saved submission.",
      );
    if (response.status === 429)
      throw new Error("Too many requests. Please try again later.");
    const messages: Record<typeof action, string> = {
      status: "Unable to load application status",
      submit: "Unable to save identity documents",
      save_pending_bank: "Unable to save bank details and proof",
      save_pending_bank_proof: "Unable to save bank proof",
      save_pending_location: "Unable to save location",
      submit_application: "Unable to submit application",
    };
    throw new Error(`${messages[action]}. Refresh saved application before retrying or contact support (HTTP ${response.status}).`);
  }
  return result;
}

export function KycStep(props: StepProps) {
  const phone = normalizeSponsorPhone(props.data.mobile);
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [panNumber, setPanNumber] = useState("");

  const [mode, setMode] = useState<ModeResult["mode"]>();
  const [checksRecorded, setChecksRecorded] = useState(false);
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [snapshot, setSnapshot] = useState<ModeResult | null>(null);
  const [view, setView] = useState(2);
  const [coords, setCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [locationConsent, setLocationConsent] = useState(false);
  const [locating, setLocating] = useState(false);
  const maxStep = submitted
    ? 5
    : snapshot?.bank_proof_saved === true && snapshot?.bank_duplicate_checked_at
      ? snapshot.location_saved_at
        ? 5
        : 4
      : pending
        ? 3
        : 2;
  const acceptSnapshot = (result: ModeResult) => {
    setChecksRecorded(
      result.duplicate_checks_recorded === true ||
      (result.check_method === "manual_entry_db_check" &&
        !!result.aadhaar_duplicate_checked_at &&
        !!result.pan_duplicate_checked_at),
    );
    setSnapshot(result);
    setPending(result.state === "pending_review");
    setSubmitted(
      (result.pending_application_submitted === true || result.application_submitted === true) &&
      result.application_completed !== false &&
      result.registration_completed !== true,
    );
    setView(
      (result.pending_application_submitted || result.application_submitted)
        ? 5
        : result.bank_proof_saved === true && result.bank_duplicate_checked_at
          ? result.location_saved_at
            ? 5
            : 4
          : result.state === "pending_review"
            ? 3
            : 2,
    );
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [readinessNotice, setReadinessNotice] = useState("");
  const [reviewAvailable, setReviewAvailable] = useState(false);
  const [documentReviewStatus, setDocumentReviewStatus] = useState<string | undefined>();
  const [sessionRequired, setSessionRequired] = useState(false);
  const handleRequestError = (e: unknown, fallback: string) => {
    if (e instanceof RegistrationSessionRequired) {
      setSessionRequired(true);
      setSnapshot(null);
    }
    setError(e instanceof Error ? e.message : fallback);
  };
  const [retry, setRetry] = useState(0);
  const [legalType, setLegalType] = useState<LegalType | null>(null);
  const [agreements, setAgreements] = useState<Record<LegalType, boolean>>({
    terms: false, agreement: false, "code-of-conduct": false,
  });
  const [termsConfirmation, setTermsConfirmation] = useState("");
  const [acceptanceModal, setAcceptanceModal] = useState<"terms" | "refund" | null>(null);
  const [termsDraft, setTermsDraft] = useState("");
  const [refundAccepted, setRefundAccepted] = useState(false);
  const [refundConfirmation, setRefundConfirmation] = useState("");
  const [consentToken, setConsentToken] = useState<string | null>(null);
  const [registrationResult, setRegistrationResult] = useState<{
    baId: string; canLogin: boolean;
  } | null>(null);
  const consentReady = (token: string) =>
    consentToken === token && agreements.terms && agreements.agreement &&
    agreements["code-of-conduct"] && refundAccepted &&
    termsConfirmation.trim() === "I accept these Terms and Conditions." &&
    refundConfirmation.trim() === "I accept the Refund Policy.";

  const allAccepted = !!consentToken && consentReady(consentToken);
  const lock = useRef(false);
  const lastNavigation = useRef<typeof props.manualNavigation>(null);
  useEffect(() => {
    const abort = new AbortController();
    setMode(undefined);
    setSnapshot(null);
    setView(2);
    setCoords(null);
    setLocationConsent(false);
    setChecksRecorded(false);
    setPending(false);
    setSubmitted(false);
    setAcknowledged(false);
    setReadinessNotice("");
    setReviewAvailable(false);
    setDocumentReviewStatus(undefined);
    setAgreements({ terms: false, agreement: false, "code-of-conduct": false });
    setTermsConfirmation("");
    setRefundAccepted(false);
    setRefundConfirmation("");
    setConsentToken(null);
    setLegalType(null);
    setAcceptanceModal(null);
    setTermsDraft("");
    setRegistrationResult(null);
    setError("");
    setSessionRequired(false);
    requestManualKyc(phone, "status", undefined, abort.signal)
      .then((result) => {
        if (abort.signal.aborted) return;
        if (result.mode !== "manual_review" && result.mode !== "digilocker")
          throw new Error("Unknown verification mode.");
        setMode(result.mode);
        acceptSnapshot(result);
      })
      .catch((e) => {
        if (!abort.signal.aborted) handleRequestError(e, "Unable to load KYC.");
      });
    return () => abort.abort();
  }, [phone, props.data.email, retry]);
  useEffect(() => {
    if (mode === "manual_review")
      props.onManualProgress?.(view, maxStep, submitted);
  }, [mode, view, maxStep, submitted, props.onManualProgress]);
  useEffect(() => {
    if (
      mode === "manual_review" &&
      props.manualNavigation &&
      props.manualNavigation !== lastNavigation.current &&
      props.manualNavigation.step >= 2 &&
      props.manualNavigation.step <= maxStep
    ) {
      lastNavigation.current = props.manualNavigation;
      setView(props.manualNavigation.step);
    }
  }, [props.manualNavigation, mode, maxStep]);
  const receiptConfirmed = mode === "manual_review" && isSubmittedForReview(snapshot) && !registrationResult;
  useEffect(() => {
    if (receiptConfirmed) clearRegistrationSession();
  }, [receiptConfirmed]);
  if (sessionRequired)
    return (
      <div style={{ fontFamily: KYC_FONT_FAMILY }} className="mx-auto w-full max-w-lg space-y-4 rounded-[24px] border border-[#06101E]/[0.06] bg-white p-5 text-gray-900 shadow-[0_20px_60px_-15px_rgba(6,16,30,0.15)] sm:p-7">
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>
        <p className="text-sm leading-relaxed text-gray-600">
          Saved application details remain on the server. Authenticate again to
          reload the current stage.
        </p>
        <button
          type="button"
          className="w-full rounded-xl bg-[#F9C744] px-5 py-3 text-sm font-semibold text-[#06101E] shadow-[0_8px_20px_-6px_rgba(249,199,68,0.5)] transition-colors hover:bg-[#E6B33D]"
          onClick={props.onRegistrationSessionRequired || props.onBackToMobile}
        >
          Sign in to continue
        </button>
      </div>
    );
  // Render the server-confirmed receipt instead of final-registration controls
  // while manual ownership review is pending.
  if (mode === "manual_review" && isSubmittedForReview(snapshot) && !registrationResult) {
    return (
      <section style={{ fontFamily: KYC_FONT_FAMILY }} className="flex min-h-[50vh] items-center justify-center px-3 py-8 text-gray-900 sm:px-4">
        <div className="w-full max-w-lg space-y-4 rounded-[24px] border border-[#06101E]/[0.06] bg-white p-5 text-center shadow-[0_20px_60px_-15px_rgba(6,16,30,0.15)] sm:rounded-[28px] sm:p-7">
          <div role="status" className="space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-9 w-9 text-green-700">
                <path d="m5 12 4 4L19 6" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-[#06101E]">Application Submitted Successfully!</h2>
            <p className="text-sm leading-relaxed text-gray-700">
              Your application has been submitted successfully. You will be able to log in once your details have been verified and your account is approved.
            </p>
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-800">
              Verification Pending
            </p>
            <p className="text-sm text-gray-600">
              No further submission is required at this stage. You can return to check your application status.
            </p>
          </div>
          <button
            type="button"
            onClick={clearNavigationHistory}
            className="w-full rounded-xl bg-[#F9C744] px-5 py-3 text-sm font-semibold text-[#06101E] shadow-[0_8px_20px_-6px_rgba(249,199,68,0.5)] transition-colors hover:bg-[#E6B33D]"
          >
            Go to Login
          </button>
        </div>
      </section>
    );
  }
  if (mode === "digilocker") return <AadhaarStep {...props} />;
  if (!mode)
    return (
      <div role="status" style={{ fontFamily: KYC_FONT_FAMILY }} className="mx-auto w-full max-w-lg space-y-3 rounded-[24px] border border-[#06101E]/[0.06] bg-white p-5 text-sm text-gray-700 shadow-[0_20px_60px_-15px_rgba(6,16,30,0.15)] sm:p-7">
        {error || "Loading identity submission…"}
        {error && (
          <button
            type="button"
            onClick={() => setRetry((v) => v + 1)}
            className="block underline"
          >
            Retry
          </button>
        )}
        {error && (
          <button
            type="button"
            onClick={props.onBackToMobile}
            className="block underline"
          >
            Return to email sign-in
          </button>
        )}
        <button
          type="button"
          onClick={props.onBack}
          className="block underline"
        >
          Previous step
        </button>
      </div>
    );
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (lock.current || pending) return;
    const form = event.currentTarget;
    const body = new FormData(form);
    body.set("aadhaar_number", aadhaarNumber.replace(/\D/g, "").slice(0, 12));
    body.set("pan_number", formatPanValue(String(body.get("pan_number") || "").trim()));
    const photo = body.get("applicant_photo");
    if (photo instanceof File && !photo.size) body.delete("applicant_photo");
    if (
      !validReviewImage(body.get("masked_aadhaar_photo")) ||
      !validReviewImage(body.get("pan_photo")) ||
      (body.has("applicant_photo") &&
        !validReviewImage(body.get("applicant_photo")))
    ) {
      setError(
        "Each document must be a non-empty JPEG or PNG image, up to 1 MB.",
      );
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await requestManualKyc(phone, "submit", body);
      if (
        result.mode !== "manual_review" ||
        result.state !== "pending_review" ||
        !result.kyc_summary?.aadhaar_photo_saved ||
        !result.kyc_summary?.pan_photo_saved
      )
        throw new Error(
          "Both identity documents could not be confirmed. Refresh to check the saved application.",
        );
      form.reset();
      setAadhaarNumber("");
      setPanNumber("");
      acceptSnapshot(result);
      // Manual application stage advances only; never set verified flags or invoke the verified registration endpoints.
    } catch (e) {
      handleRequestError(e, "Unable to submit.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const saveStage = async (
    action:
      | "save_pending_bank"
      | "save_pending_bank_proof"
      | "save_pending_location"
      | "submit_application",
    body: FormData,
  ) => {
    if (lock.current) return;
    if (action === "submit_application") {
      const token = getRegistrationToken();
      if (!token || !acknowledged || !consentReady(token)) {
        setError("Accept all agreements and confirm the application before submitting.");
        return;
      }
      body.set("acknowledge_pending", "1");
      body.set("accept_terms", "1");
      body.set("accept_agreement", "1");
      body.set("accept_code_of_conduct", "1");
      body.set("accept_terms_text", termsConfirmation.trim());
      body.set("accept_refund_policy", "1");
      body.set("accept_refund_policy_text", refundConfirmation.trim());
    }
    if (
      action === "save_pending_bank" ||
      action === "save_pending_bank_proof"
    ) {
      if (!validReviewImage(body.get("bank_proof"))) {
        setError(
          "Upload a cancelled cheque or passbook image (JPEG/PNG, up to 1 MB).",
        );
        return;
      }
    }
    if (action === "save_pending_bank") {
      for (const field of ["bank_holder_name", "bank_name", "branch_name"]) {
        const value = String(body.get(field) || "").trim();
        if (!/\p{L}/u.test(value)) {
          setError("Enter a valid account holder, bank and branch name.");
          return;
        }
        body.set(field, value);
      }
      if (body.get("account_number") !== body.get("confirm_account_number")) {
        setError("The account numbers must match.");
        return;
      }
      if (
        String(body.get("gst_in") || "").trim() &&
        !String(body.get("company_name") || "").trim()
      ) {
        setError("Enter the company name when providing GSTIN.");
        return;
      }
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await requestManualKyc(phone, action, body);
      if (result.mode !== "manual_review" || result.state !== "pending_review")
        throw new Error("Unable to confirm saved application. Refresh status.");
      if (
        (action === "save_pending_bank" ||
          action === "save_pending_bank_proof") &&
        (!result.bank_duplicate_checked_at || result.bank_proof_saved !== true)
      )
        throw new Error("Bank details were not confirmed.");
      if (action === "save_pending_location" && !result.location_saved_at)
        throw new Error("Location was not confirmed.");
      if (
        action === "submit_application" &&
        (!(result.pending_application_submitted || result.application_submitted) ||
          result.application_completed !== true ||
          result.manual_application_stage !== "submitted_for_review" ||
          result.registration_completed !== false)
      )
        throw new Error(
          "Application receipt was not confirmed. Refresh status.",
        );
      acceptSnapshot(result);
      setCoords(null);
      setLocationConsent(false);
    } catch (e) {
      handleRequestError(e, "Unable to save.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  // Final POST is the authority for registration; no separate read-only preflight.
  const submitRegistration = async () => {
    if (lock.current || !submitted || registrationResult) return;
    setReadinessNotice("");
    setReviewAvailable(false);
    setDocumentReviewStatus(undefined);
    const token = getRegistrationToken();
    if (!token || !phone) {
      handleRequestError(
        new RegistrationSessionRequired("Sign in again to continue."),
        "Session required.",
      );
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (!consentReady(token)) {
        if (consentToken !== null && consentToken !== token) {
          setAgreements({ terms: false, agreement: false, "code-of-conduct": false });
          setTermsConfirmation("");
          setRefundAccepted(false);
          setRefundConfirmation("");
          setConsentToken(null);
        }
        setReadinessNotice("Accept all three agreements and the Refund Policy, and enter both confirmation sentences exactly as shown before submitting.");
        return;
      }
      // The server must independently authorize the saved manual KYC application.
      // This flag is the requested API payload, not proof of verification.
      const payload = {
        phone,
        manual_application: false,
        accept_terms: agreements.terms ? 1 : 0,
        accept_agreement: agreements.agreement ? 1 : 0,
        accept_code_of_conduct: agreements["code-of-conduct"] ? 1 : 0,
        accept_terms_text: termsConfirmation.trim(),
        accept_refund_policy: refundAccepted ? 1 : 0,
        accept_refund_policy_text: refundConfirmation.trim(),
      };
      const submitResponse = await fetch(
        `${API_BASE_URL.replace(/\/+$/, "")}/step7-submit`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-Registration-Token": token,
          },
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          body: JSON.stringify(payload),
        },
      ).catch(() => {
        throw new Error("Registration response unavailable. Check your saved status before retrying.");
      });
      if (getRegistrationToken() !== token) {
        throw new RegistrationSessionRequired("Registration session changed. Sign in again to check the result.");
      }
      const result = await submitResponse.json().catch(() => null);
      if (getRegistrationToken() !== token) {
        throw new RegistrationSessionRequired("Registration session changed. Sign in again to check the result.");
      }
      if (!submitResponse.ok) {
        // Keep the same error shape as RTK Query for existing error handlers.
        throw {
          status: submitResponse.status,
          data: result && typeof result === "object" ? result : {
            message: `Registration request failed (HTTP ${submitResponse.status}). Check saved status before retrying.`,
          },
        };
      }
      if (!result || typeof result !== "object" || Array.isArray(result)) {
        throw new Error("Unexpected registration response. Check saved status before retrying.");
      }
      const completed = result as {
        status?: boolean; user?: { is_registered?: boolean | number; registration_step?: number; distributor_id?: string };
        can_login?: boolean;
      };
      const u = completed.user;
      if (completed.status !== true || !u ||
        (u.is_registered !== true && u.is_registered !== 1) ||
        u.registration_step !== 7 || typeof u.distributor_id !== "string" || !u.distributor_id.trim()) {
        setError("Registration completion was not confirmed. Check your saved status before retrying.");
        return;
      }
      setRegistrationResult({ baId: u.distributor_id, canLogin: completed.can_login === true });
    } catch (e: unknown) {
      if (
        getRegistrationToken() !== token ||
        e instanceof RegistrationSessionRequired ||
        isRegistrationProofError(e)
      ) {
        handleRequestError(
          new RegistrationSessionRequired(
            "Registration session expired or changed. Sign in again.",
          ),
          "Session required.",
        );
      } else {
        const apiError = e as {
          status?: unknown;
          data?: { current_step?: unknown; code?: string; message?: string; can_view_application_review?: boolean; document_review_status?: string; registration_blocker?: string };
        };
        if ((apiError.status === 409 || apiError.status === 422) && apiError.data?.code === "MANUAL_OWNERSHIP_REVIEW_PENDING") {
          const canView = apiError.data.can_view_application_review === true;
          const review = apiError.data.document_review_status;
          const accepted = review === "accepted";
          setReviewAvailable(canView);
          setDocumentReviewStatus(review);
          const blocker = apiError.data.registration_blocker;
          setReadinessNotice(accepted
            ? (blocker === "manual_verifier_not_configured"
              ? "All three documents accepted. Final registration is pending verification service configuration. No new application is required."
              : "All three documents accepted. Final registration remains pending identity and bank ownership verification. No new application is required.")
            : review === "rejected"
              ? "A document requires correction. Contact support about your saved application."
              : canView
                ? "Step 7 review is available. Document review or ownership verification remains pending."
                : "Your application is saved. Document review or ownership verification is still pending. No new application is required.");
        } else if (apiError.data?.code === "ACCOUNT_ALREADY_REGISTERED") {
          setError(
            "Distributor registration already completed. Please sign in.",
          );
        } else if (
          apiError.status === 422 &&
          Number.isInteger(apiError.data?.current_step)
        ) {
          setError(
            "Application saved. Verification is not complete. Refresh when verification is available; do not submit a new application.",
          );
        } else {
          setError(
            e instanceof Error
              ? e.message
              : apiError.data?.message ||
              "Unable to complete registration. Check saved status before retrying.",
          );
        }
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const bank = snapshot?.bank_summary;
  const cardClass =
    "rounded-2xl border border-[#06101E]/[0.08] bg-white/80 p-4 sm:p-5 shadow-[0_8px_24px_-18px_rgba(6,16,30,0.18)]";
  const labelClass =
    "mb-1.5 block text-xs font-semibold text-gray-700 sm:text-sm";
  const inputClass =
    "mt-1 block h-12 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm font-medium text-[#06101E] outline-none transition-all duration-200 placeholder:text-gray-400 focus:border-[#F9C744] focus:ring-4 focus:ring-[#F9C744]/20 sm:h-14 sm:px-4 sm:text-base disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500";
  const fileInputClass =
    "mt-2 block w-full cursor-pointer rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-xs text-gray-700 transition-colors file:mr-3 file:rounded-lg file:border-0 file:bg-[#FFF7E3] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#8A6114] hover:border-[#E6B33D] sm:text-sm";
  const buttonClass =
    "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F9C744] px-5 py-3 text-sm font-semibold text-[#06101E] shadow-[0_8px_20px_-6px_rgba(249,199,68,0.5)] transition-all duration-200 hover:bg-[#E6B33D] hover:shadow-[0_12px_28px_-8px_rgba(249,199,68,0.6)] disabled:cursor-not-allowed disabled:opacity-50";
  const subtleButtonClass =
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:border-[#E6B33D] hover:bg-[#FFFBEF] hover:text-[#8A6114] disabled:cursor-not-allowed disabled:opacity-50";
  const helperClass = "mt-1.5 block text-[11px] leading-relaxed text-gray-500 sm:text-xs";
  const errorClass =
    "rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 sm:text-sm";
  const statusCardClass =
    "flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800";

  const savedField = (label: string, value: string | null | undefined) => (
    <div className="min-w-0 space-y-1">
      <dt className="text-[11px] font-semibold text-gray-500 sm:text-xs">{label}</dt>
      <dd className="break-words rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm font-medium text-gray-900">
        {value || "Not available"}
      </dd>
    </div>
  );

  const kyc = snapshot?.kyc_summary;
  const kycSummary = kyc ? (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {savedField("Aadhaar number (masked)", kyc.aadhaar_masked)}
      {savedField("PAN number (masked)", kyc.pan_masked)}
      {savedField("Masked Aadhaar document", kyc.aadhaar_photo_saved ? "Uploaded" : "Not recorded")}
      {savedField("PAN document", kyc.pan_photo_saved ? "Uploaded" : "Not recorded")}
      {savedField("Applicant photo (optional)", kyc.applicant_photo_saved ? "Uploaded" : "Not uploaded")}
      {savedField("Document consent", kyc.consented_at ? "Recorded" : "Not recorded")}
    </dl>
  ) : (
    <p role="status" className="text-sm leading-relaxed text-gray-700">
      Saved details are unavailable. Refresh saved application to reload them. Do not upload the documents again.
    </p>
  );

  const bankSummary = bank && (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {savedField("Account holder", bank.bank_holder_name)}
      {savedField("Title", bank.title)}
      {savedField("Entity type", bank.type_of_entity)}
      {savedField("Bank name", bank.bank_name)}
      {savedField("Branch name", bank.branch_name)}
      {savedField("IFSC", bank.bank_ifsc)}
      {savedField("Account number (masked)", "•••• " + bank.account_last4)}
      {savedField("Account type", bank.account_type)}
      {bank.company_name && savedField("Company name", bank.company_name)}
      {bank.gst_in && savedField("GSTIN (masked)", bank.gst_in)}
    </dl>
  );

  const markConsent = () => setConsentToken(getRegistrationToken() || null);
  const checkClass = "h-4 w-4 shrink-0 accent-[#C9922A]";
  const agreementFields = (
    <fieldset disabled={busy} className={`${cardClass} space-y-3`}>
      <legend className="px-1 text-sm font-bold text-[#06101E]">Terms &amp; Conditions</legend>
      {([[
        "terms",
        "Terms of Use",
      ], ["agreement", "Distributor Agreement"], ["code-of-conduct", "Code of Conduct"]] as const).map(([type, label]) => (
        <div key={type} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2 last:border-0 last:pb-0">
          <label className="flex items-center gap-2 text-xs font-medium text-gray-700 sm:text-sm">
            <input
              type="checkbox"
              className={checkClass}
              checked={agreements[type]}
              onChange={(e) => {
                const checked = e.target.checked;
                if (type === "terms" && checked) {
                  setTermsDraft("");
                  setAcceptanceModal("terms");
                  return;
                }
                markConsent();
                setAgreements((old) => ({ ...old, [type]: checked }));
                if (type === "terms") setTermsConfirmation("");
              }}
            />
            I accept the {label}
          </label>
          <button type="button" className="text-xs font-semibold text-[#A87516] underline underline-offset-2" onClick={() => setLegalType(type)}>
            Read document
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs font-medium text-gray-700 sm:text-sm">
          <input
            type="checkbox"
            className={checkClass}
            checked={refundAccepted}
            onChange={(e) => {
              if (e.target.checked) {
                setAcceptanceModal("refund");
                return;
              }
              setRefundAccepted(false);
              setRefundConfirmation("");
            }}
          />
          I accept the Refund Policy.
        </label>
        <button type="button" className="text-xs font-semibold text-[#A87516] underline underline-offset-2" onClick={() => setAcceptanceModal("refund")}>
          Read policy
        </button>
      </div>
    </fieldset>
  );

  const sectionHeading = [
    "Manual KYC",
    "Bank details",
    "Location consent",
    "Review application",
  ][view - 2] || "Manual KYC";

  return (
    <section
      style={{
        fontFamily: KYC_FONT_FAMILY,
        "--gold": KYC_THEME.gold,
        "--gold-dark": KYC_THEME.goldDark,
        "--gold-deep": KYC_THEME.goldDeep,
        "--navy": KYC_THEME.navy,
        "--navy-soft": KYC_THEME.navySoft,
      } as React.CSSProperties}
      className="min-h-[60vh] px-3 py-6 text-gray-900 sm:px-4 sm:py-10"
    >
      <div className="mx-auto w-full max-w-2xl">
        <div className="relative overflow-hidden rounded-[20px] border border-[#06101E]/[0.06] bg-white/90 px-4 py-6 shadow-[0_20px_60px_-15px_rgba(6,16,30,0.15)] backdrop-blur-xl sm:rounded-[28px] sm:px-6 sm:py-8 md:px-9">
          <div className="pointer-events-none absolute -top-16 left-1/2 h-40 w-40 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,_rgba(249,199,68,0.28)_0%,_rgba(249,199,68,0)_70%)] blur-xl" />

          <div className="relative space-y-5 sm:space-y-6">
            <header className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F9C744] via-[#E6B33D] to-[#C9922A] shadow-[0_8px_20px_-6px_rgba(249,199,68,0.55)] sm:h-12 sm:w-12 sm:rounded-2xl">
                {view === 2 ? <ShieldCheck className="h-5 w-5 text-[#06101E] sm:h-6 sm:w-6" /> : view === 3 ? <CreditCard className="h-5 w-5 text-[#06101E] sm:h-6 sm:w-6" /> : view === 4 ? <MapPin className="h-5 w-5 text-[#06101E] sm:h-6 sm:w-6" /> : <FileCheck2 className="h-5 w-5 text-[#06101E] sm:h-6 sm:w-6" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold tracking-tight text-[#06101E] sm:text-2xl">{sectionHeading}</h2>
                  <span className="rounded-full border border-[#F9C744]/50 bg-[#FFFBEF] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#A87516] sm:text-xs">
                    Manual review
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium leading-relaxed text-gray-500 sm:text-sm">
                  Upload your documents and submit your application for manual KYC review. Distributor access is available only after verification and registration are completed.
                </p>
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-700 sm:text-xs">
                  <LockKeyhole className="h-3 w-3" /> Secure registration process
                </div>
              </div>
            </header>

            {acceptanceModal && (
              <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#06101E]/70 px-3 py-5 backdrop-blur-sm sm:px-4">
                <div role="dialog" aria-modal="true" aria-label={acceptanceModal === "terms" ? "Accept Terms of Use" : "Refund Policy"} className="relative w-full max-w-md space-y-4 rounded-[24px] bg-white p-5 shadow-[0_30px_80px_-20px_rgba(6,16,30,0.5)] sm:p-7">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF3CC] text-[#A87516] sm:h-14 sm:w-14">
                    <FileText className="h-6 w-6 sm:h-7 sm:w-7" />
                  </div>
                  <h3 className="text-center text-lg font-bold tracking-tight text-[#06101E] sm:text-xl">
                    {acceptanceModal === "terms" ? "Accept Terms of Use" : "Refund Policy"}
                  </h3>
                  {acceptanceModal === "terms" ? (
                    <>
                      <button type="button" className="block text-sm font-semibold text-[#A87516] underline underline-offset-2" onClick={() => { setAcceptanceModal(null); setLegalType("terms"); }}>
                        Read Terms of Use
                      </button>
                      <label className={labelClass}>
                        Type: I accept these Terms and Conditions.
                        <input autoFocus className={inputClass} value={termsDraft} onChange={(e) => setTermsDraft(e.target.value)} onPaste={(e) => e.preventDefault()} />
                      </label>
                    </>
                  ) : (
                    <p className="text-sm leading-relaxed text-gray-600">
                      In the event of a refund, a 5% deduction will be applied to the total refundable amount towards administrative and processing charges. By proceeding with a purchase, the customer acknowledges and agrees to this refund policy as outlined in our Service Level Agreement (SLA).
                    </p>
                  )}
                  <button
                    type="button"
                    className={buttonClass}
                    disabled={acceptanceModal === "terms" && termsDraft.trim() !== "I accept these Terms and Conditions."}
                    onClick={() => {
                      markConsent();
                      if (acceptanceModal === "terms") {
                        setTermsConfirmation(termsDraft.trim());
                        setAgreements((old) => ({ ...old, terms: true }));
                      } else {
                        setRefundAccepted(true);
                        setRefundConfirmation("I accept the Refund Policy.");
                      }
                      setAcceptanceModal(null);
                    }}
                  >
                    I Agree
                  </button>
                  <button type="button" className="w-full py-1 text-sm font-semibold text-gray-500 hover:text-gray-800" onClick={() => setAcceptanceModal(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <LegalModal isOpen={legalType !== null} type={legalType} onClose={() => setLegalType(null)} />

            {pending ? (
              <div className="space-y-4">
                {view === 2 && (
                  <div className={`${cardClass} space-y-4`}>
                    <div className="flex items-center gap-2">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-green-100 text-green-700">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#06101E] sm:text-base">Saved identity details</h3>
                        <p className="text-[11px] text-gray-500 sm:text-xs">Your documents have been received.</p>
                      </div>
                    </div>
                    {kycSummary}
                    <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-relaxed text-blue-800 sm:text-sm">
                      Database comparison: {checksRecorded ? "Recorded — no comparable match" : "Recorded status unavailable"}. Identity ownership is not verified.
                    </p>
                    <button type="button" className={buttonClass} onClick={() => setView(3)}>
                      Continue to Bank details
                    </button>
                  </div>
                )}

                {view === 3 && (
                  <div className={`${cardClass} space-y-4`}>
                    {snapshot?.bank_duplicate_checked_at ? (
                      <>
                        {bankSummary}
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800 sm:text-sm">
                          Bank details saved; ownership review pending.
                        </div>
                        {submitted ? (
                          <p className="text-sm text-gray-600">Application submitted. Contact support for changes.</p>
                        ) : snapshot.bank_proof_saved === true ? (
                          <>
                            <p className="flex items-center gap-2 text-sm font-semibold text-green-700"><CheckCircle2 className="h-4 w-4" /> Bank proof uploaded.</p>
                            <button type="button" disabled={busy} className={buttonClass} onClick={() => setView(4)}>
                              Continue to Location
                            </button>
                          </>
                        ) : snapshot.bank_proof_saved === false ? (
                          <form
                            className="space-y-4"
                            onSubmit={(e) => {
                              e.preventDefault();
                              void saveStage("save_pending_bank_proof", new FormData(e.currentTarget));
                            }}
                          >
                            <label className={labelClass}>
                              Bank ownership proof <span className="text-red-600">*</span>
                              <input required disabled={busy} type="file" name="bank_proof" accept="image/jpeg,image/png" className={fileInputClass} />
                              <span className={helperClass}>Cancelled cheque or passbook showing account holder, account number and IFSC. JPEG/PNG, maximum 1 MB.</span>
                            </label>
                            <button type="submit" disabled={busy} className={buttonClass}>
                              {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Uploading…</> : <><UploadCloud className="h-4 w-4" /> Upload proof and continue</>}
                            </button>
                          </form>
                        ) : (
                          <p role="alert" className={errorClass}>Bank proof status unavailable. Refresh after the backend update.</p>
                        )}
                      </>
                    ) : (
                      <form
                        className="space-y-4"
                        autoComplete="off"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const form = e.currentTarget;
                          const body = new FormData(form);
                          body.set("bank_ifsc", String(body.get("bank_ifsc") || "").trim().toUpperCase());
                          body.set("gst_in", String(body.get("gst_in") || "").trim().toUpperCase());
                          void saveStage("save_pending_bank", body);
                        }}
                      >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {([
                            ["bank_holder_name", "Account holder name"],
                            ["bank_name", "Bank name"],
                            ["branch_name", "Branch name"],
                          ] as const).map(([name, label]) => (
                            <label key={name} className={labelClass}>
                              {label} <span className="text-red-600">*</span>
                              <input required name={name} maxLength={191} className={inputClass} placeholder={`Enter ${label.toLowerCase()}`} />
                            </label>
                          ))}
                          <label className={labelClass}>
                            Title <span className="text-red-600">*</span>
                            <select name="title" required className={inputClass} defaultValue="">
                              <option value="" disabled>Choose title</option>
                              {["Mr.", "Mrs.", "Ms.", "Dr.", "Smt.", "Sri.", "Kumari", "M/s"].map((value) => <option key={value}>{value}</option>)}
                            </select>
                          </label>
                          <label className={labelClass}>
                            Entity type <span className="text-red-600">*</span>
                            <select name="type_of_entity" required className={inputClass} defaultValue="individual">
                              <option value="individual">Individual</option>
                              <option value="huf">HUF</option>
                              <option value="sole_proprietorship">Sole proprietorship</option>
                            </select>
                          </label>
                          <label className={labelClass}>
                            GSTIN (optional)
                            <input name="gst_in" maxLength={15} pattern="[A-Za-z0-9]{15}" className={`${inputClass} uppercase`} placeholder="Enter 15-character GSTIN" />
                          </label>
                          <label className={labelClass}>
                            Company name (if GSTIN supplied)
                            <input name="company_name" maxLength={191} className={inputClass} placeholder="Enter company name" />
                          </label>
                          <label className={labelClass}>
                            Account number <span className="text-red-600">*</span>
                            <input required name="account_number" inputMode="numeric" pattern="[0-9]{6,20}" maxLength={20} className={inputClass} placeholder="Enter account number" />
                          </label>
                          <label className={labelClass}>
                            Confirm account number <span className="text-red-600">*</span>
                            <input required name="confirm_account_number" inputMode="numeric" pattern="[0-9]{6,20}" maxLength={20} className={inputClass} placeholder="Re-enter account number" />
                          </label>
                          <label className={labelClass}>
                            IFSC <span className="text-red-600">*</span>
                            <input required name="bank_ifsc" maxLength={11} pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}" className={`${inputClass} uppercase`} placeholder="e.g. HDFC0001234" />
                          </label>
                          <label className={labelClass}>
                            Account type <span className="text-red-600">*</span>
                            <select name="account_type" required className={inputClass} defaultValue="savings">
                              <option value="savings">Savings</option>
                              <option value="current">Current</option>
                            </select>
                          </label>
                        </div>
                        <label className={labelClass}>
                          Bank ownership proof <span className="text-red-600">*</span>
                          <input required type="file" name="bank_proof" accept="image/jpeg,image/png" className={fileInputClass} />
                          <span className={helperClass}>Upload a cancelled cheque or passbook page showing the account holder name, account number and IFSC. JPEG or PNG, up to 1 MB.</span>
                        </label>
                        <button type="submit" disabled={busy} className={buttonClass}>
                          {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : "Save and continue"}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {view === 4 && maxStep >= 4 && (
                  <div className={`${cardClass} space-y-4`}>
                    {snapshot?.location_saved_at ? (
                      <>
                        <div className={statusCardClass}>
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                          <p>Location consent and coordinates received. Location eligibility is not verified.</p>
                        </div>
                        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {savedField("Location consent", "Recorded")}
                          {savedField("Location capture", "Saved")}
                        </dl>
                        <button type="button" className={buttonClass} onClick={() => setView(5)}>Continue to Review</button>
                      </>
                    ) : (
                      <div className="space-y-4">
                        <label className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs font-medium leading-relaxed text-gray-700 sm:text-sm">
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 shrink-0 accent-[#C9922A]"
                            checked={locationConsent}
                            onChange={(e) => {
                              setLocationConsent(e.target.checked);
                              if (!e.target.checked) setCoords(null);
                            }}
                          />
                          I consent to saving my current location for application review.
                        </label>
                        <button
                          type="button"
                          disabled={!locationConsent || locating || busy}
                          className={subtleButtonClass}
                          onClick={() => {
                            setError("");
                            if (!navigator.geolocation) {
                              setError("Location is not supported by this browser.");
                              return;
                            }
                            setLocating(true);
                            navigator.geolocation.getCurrentPosition(
                              (position) => {
                                setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude });
                                setLocating(false);
                              },
                              () => {
                                setError("Location could not be captured. Check browser permissions and retry.");
                                setLocating(false);
                              },
                              { timeout: 15000, maximumAge: 0 },
                            );
                          }}
                        >
                          {locating ? <><Loader2 className="h-4 w-4 animate-spin" /> Capturing…</> : <><MapPin className="h-4 w-4" /> {coords ? "Capture again" : "Capture location"}</>}
                        </button>
                        {coords && <p className="text-xs font-semibold text-green-700">Location captured successfully.</p>}
                        <button
                          type="button"
                          disabled={!locationConsent || !coords || busy || locating}
                          className={buttonClass}
                          onClick={() => {
                            if (!coords || !locationConsent) return;
                            const body = new FormData();
                            body.set("location_consent", "1");
                            body.set("latitude", String(coords.latitude));
                            body.set("longitude", String(coords.longitude));
                            void saveStage("save_pending_location", body);
                          }}
                        >
                          {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : "Save and continue"}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {view === 5 && maxStep >= 5 && (
                  <div className={`${cardClass} space-y-4`}>
                    <div>
                      <h3 className="text-base font-bold text-[#06101E] sm:text-lg">
                        {reviewAvailable && submitted ? "Step 7 — Review Application" : submitted ? "Application received" : "Review your application"}
                      </h3>
                      <p className="mt-1 text-xs text-gray-500 sm:text-sm">Please review the saved information and confirm the required agreements.</p>
                    </div>
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {savedField("Identity", props.data.full_name)}
                      {savedField("Sponsor", props.data.sponsor_id)}
                      {savedField("KYC documents", documentReviewStatus === "accepted" && submitted ? "Accepted — identity verification pending" : "Received — verification pending")}
                      {savedField("Bank", documentReviewStatus === "accepted" && submitted ? "Proof accepted — ownership verification pending" : "Details saved — ownership review pending")}
                      {savedField("Location", "Received — eligibility pending")}
                    </dl>
                    {kycSummary}
                    {bankSummary}
                    {submitted ? (
                      <>
                        {!registrationResult && (
                          <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-relaxed text-blue-800 sm:text-sm">
                            Your application is submitted for manual KYC review. No BA ID or distributor access has been granted by this submission. You can return with your email and registration password to view this receipt.
                          </p>
                        )}
                        {registrationResult ? (
                          <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-4">
                            <p className="font-semibold text-green-800">Registration submitted — BA ID: {registrationResult.baId}</p>
                            {registrationResult.canLogin ? (
                              <a className="mt-2 inline-block text-sm font-semibold text-[#A87516] underline underline-offset-2" href="/distributor/login/">Continue to login</a>
                            ) : <p className="mt-1 text-sm text-gray-600">Admin activation is pending. You can sign in after approval.</p>}
                          </div>
                        ) : (
                          <>
                            {agreementFields}
                            <button type="button" disabled={busy || !allAccepted} className={buttonClass} onClick={() => void submitRegistration()}>
                              {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting registration…</> : "Submit registration"}
                            </button>
                          </>
                        )}
                        {readinessNotice && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 sm:text-sm">{readinessNotice}</p>}
                      </>
                    ) : (
                      <>
                        {agreementFields}
                        <label className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs leading-relaxed text-gray-700 sm:text-sm">
                          <input className="mt-0.5 h-4 w-4 shrink-0 accent-[#C9922A]" type="checkbox" checked={acknowledged} disabled={busy} onChange={(e) => setAcknowledged(e.target.checked)} />
                          I confirm these details are submitted for review. Identity, bank ownership, location eligibility and final distributor activation remain pending.
                        </label>
                        <button
                          type="button"
                          disabled={!acknowledged || !allAccepted || busy}
                          className={buttonClass}
                          onClick={() => {
                            const body = new FormData();
                            body.set("acknowledge_pending", "1");
                            void saveStage("submit_application", body);
                          }}
                        >
                          {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</> : "Submit application"}
                        </button>
                      </>
                    )}
                  </div>
                )}

                {error && <p role="alert" className={errorClass}>{error}</p>}
                <button type="button" disabled={busy || locating} onClick={() => setRetry((value) => value + 1)} className="text-xs font-semibold text-gray-500 underline underline-offset-4 hover:text-[#A87516] sm:text-sm">
                  Refresh saved application
                </button>
              </div>
            ) : (
              <form onSubmit={submit} autoComplete="off" className="space-y-4">
                <div className={cardClass}>
                  <div className="mb-4 flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFF3CC] text-[#A87516]">
                      <UserRound className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#06101E] sm:text-base">Identity details</h3>
                      <p className="text-[11px] text-gray-500 sm:text-xs">Enter your Aadhaar and PAN details.</p>
                    </div>
                  </div>

                  <div className="space-y-5">
                    <div>
                      <label htmlFor="aadhaar_number" className={labelClass}>
                        Aadhaar number <span className="text-red-600">*</span>
                      </label>
                      <input
                        required
                        id="aadhaar_number"
                        name="aadhaar_number"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{4}-[0-9]{4}-[0-9]{4}"
                        maxLength={14}
                        autoComplete="off"
                        value={formatAadhaarDisplay(aadhaarNumber)}
                        onChange={(event) =>
                          setAadhaarNumber(event.target.value.replace(/\D/g, "").slice(0, 12))
                        }
                        placeholder="Enter 12 digit Aadhaar number"
                        className={inputClass}
                      />
                      <span className={helperClass}>Enter 12 digit numbers.</span>
                    </div>

                    <div>
                      <label htmlFor="pan_number" className={labelClass}>
                        PAN number <span className="text-red-600">*</span>
                      </label>
                      <div className="relative">
                        <input
                          required
                          id="pan_number"
                          name="pan_number"
                          type="text"
                          inputMode="text"
                          autoCapitalize="characters"
                          autoComplete="off"
                          spellCheck={false}
                          pattern="[A-Z]{5}[0-9]{4}[A-Z]"
                          title="Enter PAN in the format AAAAA9999A"
                          maxLength={10}
                          value={panNumber}
                          onChange={(event) => setPanNumber(formatPanValue(event.target.value))}
                          placeholder="ABCDE1234F"
                          className={`${inputClass} pr-12 font-mono uppercase tracking-[0.12em]`}
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md bg-[#FFF7E3] px-2 py-1 text-[9px] font-bold tracking-wider text-[#A87516] sm:text-[10px]">
                          PAN
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className={cardClass}>
                  <div className="mb-4 flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFF3CC] text-[#A87516]">
                      <UploadCloud className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#06101E] sm:text-base">Upload identity documents</h3>
                      <p className="text-[11px] text-gray-500 sm:text-xs">Accepted formats: JPEG or PNG, up to 1 MB per document.</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <label className={labelClass}>
                      Masked Aadhaar photo <span className="text-red-600">*</span>
                      <input required type="file" name="masked_aadhaar_photo" accept="image/jpeg,image/png" className={fileInputClass} />
                      <span className={helperClass}>Use a masked Aadhaar showing only the last four digits. JPEG or PNG, up to 1 MB.</span>
                    </label>
                    <label className={labelClass}>
                      PAN card photo <span className="text-red-600">*</span>
                      <input required type="file" name="pan_photo" accept="image/jpeg,image/png" className={fileInputClass} />
                      <span className={helperClass}>Upload a clear image of your PAN card. JPEG or PNG, up to 1 MB.</span>
                    </label>
                    <label className={labelClass}>
                      Applicant photo <span className="font-normal text-gray-400">(optional)</span>
                      <input type="file" name="applicant_photo" accept="image/jpeg,image/png" className={fileInputClass} />
                      <span className={helperClass}>Optional photograph of the applicant. JPEG or PNG, up to 1 MB.</span>
                    </label>
                  </div>
                </div>

                <label className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/80 p-3 text-xs font-medium leading-relaxed text-blue-800 sm:text-sm">
                  <input type="checkbox" name="consent" value="1" required className="mt-0.5 h-4 w-4 shrink-0 accent-[#C9922A]" />
                  <span>I consent to the secure processing of these documents for identity verification.</span>
                </label>

                {error && <p role="alert" className={errorClass}>{error}</p>}

                <button type="submit" disabled={busy} className={buttonClass}>
                  {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting documents…</> : <><ShieldCheck className="h-4 w-4" /> Save identity documents and continue</>}
                </button>
              </form>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => (view > 2 ? setView(view - 1) : props.onBack?.())}
                className="inline-flex items-center gap-2 py-2 text-xs font-semibold text-gray-500 transition-colors hover:text-[#A87516] disabled:opacity-50 sm:text-sm"
              >
                <ArrowLeft className="h-4 w-4" /> Previous step
              </button>
              <span className="text-[10px] font-medium text-gray-400 sm:text-xs">IndieKonnect Distributor</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
