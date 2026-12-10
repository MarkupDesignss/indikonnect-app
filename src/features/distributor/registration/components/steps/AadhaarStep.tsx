// components/distributor/registration/components/steps/AadhaarStep.tsx

"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  PlusCircle,
  AlertTriangle,
  X,
  Loader2,
  CheckCircle,
  Fingerprint,
  ShieldCheck,
  Smartphone,
  User,
  Calendar,
  UploadCloud,
  FileText,
} from "lucide-react";

import { InfoBox } from "@/features/distributor/registration/components/InfoBox";
import { FormActions } from "@/features/distributor/registration/components/FormActions";
import { StepProps } from "@/features/distributor/registration/types/index";
import { useAppDispatch } from "@/lib/redux/hooks";
import { showToast } from "@/lib/slices/toastSlice";
import {
  useStep3AadhaarMutation,
  useLazyGetStepDataQuery,
  distributorAuthApi,
} from "@/lib/redux/api/distributor/distributorauthApis";
import authApi from "@/lib/redux/api/authApi";
import { readCaughtMessage } from "@/lib/utils/readCaughtMessage";

const theme = {
  font: "'Inter', 'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
  gold: "#F9C744",
  goldDark: "#E6B33D",
  goldDeep: "#C9922A",
  navy: "#06101E",
  navySoft: "#0B1B2E",
};

type AadhaarSubStep =
  "enter_aadhaar" | "enter_otp" | "verified" | "submitted" | "uploaded";

// GET step-data may return flags at the root, step_data, user or profile level.
const readStepField = (result: any, key: string): any => {
  const step = result?.step_data ?? result?.data?.step_data;
  return (
    result?.[key] ??
    step?.[key] ??
    step?.distributor_profile?.[key] ??
    step?.user?.[key] ??
    result?.data?.[key] ??
    result?.data?.distributor_profile?.[key] ??
    result?.data?.user?.[key]
  );
};
const isServerTrue = (value: unknown): boolean =>
  value === true || value === 1 || value === "1" || value === "true";
const isServerFalse = (value: unknown): boolean =>
  value === false || value === 0 || value === "0" || value === "false";

// Only the server can authorize moving on without OTP.
const canProceedWithoutOtp = (result: any): boolean => {
  const details = result?.data ?? result;
  return (
    result?.status === true &&
    (result?.aadhaar_submitted ?? details?.aadhaar_submitted) === true &&
    (result?.otp_required ?? details?.otp_required) === false &&
    Number(result?.next_step ?? details?.next_step) === 4
  );
};

const REFERENCE_ID_KEY = "distributor_aadhaar_reference_id";
const VERIFIED_AADHAAR_KEY = "distributor_verified_aadhaar";
const NAME_KEY = "distributor_aadhaar_name_as_per_pan";
const DOB_KEY = "distributor_aadhaar_date_of_birth";

// The supplied API contract shows a PDF document.
const isPdf = (file: File): boolean =>
  file.size > 0 &&
  (file.type === "application/pdf" ||
    (!file.type && /\.pdf$/i.test(file.name)));

const isVerifiedAndMayContinue = (result: any): boolean =>
  result?.status === true &&
  (result?.aadhaar_verified ?? result?.data?.aadhaar_verified) === true &&
  (result?.otp_required ?? result?.data?.otp_required) !== true &&
  Number(result?.next_step ?? result?.data?.next_step) === 4;

// ✅ Helper: Convert "2008-10-01 00:00:00" → "01/10/2008"
const formatDateToDDMMYYYY = (dateStr: string): string => {
  if (!dateStr) return "";
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const [, year, month, day] = match;
    return `${day}/${month}/${year}`;
  }
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) return dateStr;
  return "";
};

export const AadhaarStep: React.FC<StepProps> = ({
  data,
  errors,
  onChange,
  onNext,
  onBack,
  onBackToMobile,
}) => {
  const dispatch = useAppDispatch();

  // API Loading States
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  // UI States
  const [aadhaarError, setAadhaarError] = useState("");
  const [aadhaarDoc, setAadhaarDoc] = useState<File | null>(null);
  const [docError, setDocError] = useState("");
  const [aadhaarDocUploaded, setAadhaarDocUploaded] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const requestInFlight = useRef(false);
  const [otpError, setOtpError] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isDataLoadedFromAPI, setIsDataLoadedFromAPI] = useState(false);
  const [aadhaarLast4, setAadhaarLast4] = useState("");

  // Step States
  const [subStep, setSubStep] = useState<AadhaarSubStep>("enter_aadhaar");
  const [referenceId, setReferenceId] = useState("");
  const [otp, setOtp] = useState("");

  // ✅ FIX: Navigation locks to prevent double-clicks / double API calls
  const [isNavigating, setIsNavigating] = useState(false);
  const hasNavigatedRef = useRef(false);

  const [step3Aadhaar] = useStep3AadhaarMutation();
  const [getStepData, { isLoading: isLoadingStepData }] =
    useLazyGetStepDataQuery();

  // ==========================================
  // LOAD PHONE
  // ==========================================
  useEffect(() => {
    const savedPhone =
      localStorage.getItem("distributor_verified_phone") ||
      localStorage.getItem("distributor_mobile") ||
      "";
    if (savedPhone) {
      const clean = savedPhone.trim().replace(/[^\d+]/g, "");
      const formattedPhone = clean.startsWith("+")
        ? clean
        : clean.length === 12 && clean.startsWith("91")
          ? "+" + clean
          : "+91" + clean.replace(/^0+/, "");
      setPhoneNumber(formattedPhone);
    }
  }, []);

  // ==========================================
  // Discard legacy OTP state. A fresh upload is required after reload unless
  // the server confirms that Step 3 has already been submitted/verified.
  // ==========================================
  useEffect(() => {
    localStorage.removeItem(REFERENCE_ID_KEY);
    localStorage.removeItem(VERIFIED_AADHAAR_KEY);
  }, []);

  // ==========================================
  // BACKFILL MASKED AADHAAR
  // ==========================================
  useEffect(() => {
    if (!data.aadhaar_verified) return;
    if (aadhaarLast4) return;

    const fromProps = String(data.aadhaar_number || "");
    if (fromProps.includes("*")) {
      setAadhaarLast4(fromProps);
      return;
    }

    const digits = fromProps.replace(/\D/g, "");
    if (digits.length === 12) {
      setAadhaarLast4("****" + digits.slice(-4));
    }
  }, [data.aadhaar_verified, data.aadhaar_number]);

  // ==========================================
  // FETCH STEP DATA
  // ==========================================
  const fetchStepData = async () => {
    const email = data.email || localStorage.getItem("distributor_email") || "";
    if (!email) return;

    try {
      const response = await getStepData({ step: "3", phone: email }).unwrap();

      if (response.status === true) {
        const root = response as any;
        const savedStep =
          root.step_data ?? root.data?.step_data ?? root.data ?? {};
        const userData = savedStep.user ?? {};

        // ✅ AUTO-FILL Name as per PAN
        if (userData?.full_name && !data.aadhaar_name_as_per_pan) {
          const savedName = localStorage.getItem(NAME_KEY);
          const nameToFill = savedName || userData.full_name;
          onChange({
            target: { name: "aadhaar_name_as_per_pan", value: nameToFill },
          } as any);
        } else if (userData?.full_name && !localStorage.getItem(NAME_KEY)) {
          localStorage.setItem(NAME_KEY, userData.full_name);
        }

        // ✅ AUTO-FILL Date of Birth
        if (userData?.date_of_birth && !data.aadhaar_date_of_birth) {
          const savedDob = localStorage.getItem(DOB_KEY);
          const dobToFill =
            savedDob || formatDateToDDMMYYYY(userData.date_of_birth);
          if (dobToFill) {
            onChange({
              target: { name: "aadhaar_date_of_birth", value: dobToFill },
            } as any);
          }
        } else if (userData?.date_of_birth && !localStorage.getItem(DOB_KEY)) {
          const formatted = formatDateToDDMMYYYY(userData.date_of_birth);
          if (formatted) localStorage.setItem(DOB_KEY, formatted);
        }

        const uploaded = isServerTrue(
          readStepField(response, "adhar_doc_uploaded"),
        );
        const verified = isServerTrue(
          readStepField(response, "aadhaar_verified"),
        );
        const otpRequired = readStepField(response, "otp_required");
        const nextStep = Number(readStepField(response, "next_step"));
        const submittedFlag = readStepField(response, "aadhaar_submitted");
        const submitted = isServerTrue(submittedFlag);
        const mayContinue =
          (submitted || (uploaded && !isServerFalse(submittedFlag))) &&
          isServerFalse(otpRequired) &&
          nextStep >= 4;
        setAadhaarDocUploaded(uploaded);
        setIsDataLoadedFromAPI(true);
        onChange({
          target: { name: "aadhaar_verified", value: verified },
        } as any);
        if (
          (verified && !isServerTrue(otpRequired)) ||
          mayContinue ||
          uploaded
        ) {
          const last4 = String(readStepField(response, "aadhaar_last4") ?? "")
            .replace(/\D/g, "")
            .slice(-4);
          const masked = last4.length === 4 ? "****" + last4 : "";
          setAadhaarLast4(masked);
          onChange({
            target: { name: "aadhaar_number", value: masked },
          } as any);
          if (verified || submitted || mayContinue) {
            onChange({
              target: { name: "aadhaar_consent", value: true },
            } as any);
          }
          setSubStep(
            verified && !isServerTrue(otpRequired)
              ? "verified"
              : mayContinue
                ? "submitted"
                : "uploaded",
          );
          setAadhaarError("");
          clearDocument();
          localStorage.removeItem(REFERENCE_ID_KEY);
          localStorage.removeItem(VERIFIED_AADHAAR_KEY);
          setReferenceId("");
          setOtp("");
        } else {
          setSubStep("enter_aadhaar");
          setAadhaarLast4("");
          if (String(data.aadhaar_number || "").includes("*")) {
            onChange({ target: { name: "aadhaar_number", value: "" } } as any);
          }
        }
      }
    } catch (error: any) {
      if (error?.status !== 404) {
        dispatch(
          showToast({
            message: error?.data?.message || "Failed to load Aadhaar data",
            type: "error",
          }),
        );
      }
    }
  };

  useEffect(() => {
    const loadData = async () => {
      const email =
        data.email || localStorage.getItem("distributor_email") || "";
      if (email) await fetchStepData();
    };
    loadData();
  }, [data.email]);

  // ==========================================
  // CLEAR REGISTRATION DATA
  // ==========================================
  const clearAllRegistrationData = () => {
    sessionStorage.removeItem("distributor_temp_token");
    sessionStorage.removeItem("distributor_placement_access_token");
    const itemsToRemove = [
      "verified_phone",
      "phone_verified",
      "distributor_mobile",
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
      "distributor_application_data",
      "distributor_application_status",
      "distributor_verified_phone",
      "distributor_phone_verified",
      "distributor_verified_email",
      "distributor_email_verified",
      "distributor_temp_token",
      "distributor_email",
      REFERENCE_ID_KEY,
      VERIFIED_AADHAAR_KEY,
      NAME_KEY,
      DOB_KEY,
    ];
    itemsToRemove.forEach((item) => localStorage.removeItem(item));
    try {
      dispatch(distributorAuthApi.util.resetApiState());
      dispatch(authApi.util.resetApiState());
    } catch (error) {
      console.error("Error resetting API:", error);
    }
  };

  const handleNewRegistration = () => {
    clearAllRegistrationData();
    setShowConfirmModal(false);
    onBackToMobile?.();
  };

  const isFromAPI = (value: string) => value?.includes("*") || false;

  // ==========================================
  // STEP 3: UPLOAD AADHAAR DOCUMENT
  // ==========================================
  const handleDocumentChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file || !isPdf(file)) {
      setAadhaarDoc(null);
      setDocError(file ? "Please select a valid, non-empty PDF file." : "");
      event.target.value = "";
      return;
    }
    setAadhaarDoc(file);
    setDocError("");
    setAadhaarError("");
  };

  const clearDocument = () => {
    setAadhaarDoc(null);
    setDocError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const navigateNext = async () => {
    if (!onNext || hasNavigatedRef.current) return;
    hasNavigatedRef.current = true;
    setIsNavigating(true);
    try {
      await onNext();
    } finally {
      hasNavigatedRef.current = false;
      setIsNavigating(false);
    }
  };

  const finishSubmission = async (response: any, cleanNumber: string) => {
    const verified =
      (response?.aadhaar_verified ?? response?.data?.aadhaar_verified) === true;
    const last4 = String(
      response?.aadhaar_last4 ?? response?.data?.aadhaar_last4 ?? cleanNumber,
    )
      .replace(/\D/g, "")
      .slice(-4);
    const masked = last4.length === 4 ? "****" + last4 : "";
    localStorage.removeItem(REFERENCE_ID_KEY);
    localStorage.removeItem(VERIFIED_AADHAAR_KEY);
    setReferenceId("");
    setOtp("");
    setOtpError("");
    setAadhaarError("");
    clearDocument();
    setAadhaarDocUploaded(true);
    setAadhaarLast4(masked);
    setSubStep(verified ? "verified" : "submitted");
    onChange({ target: { name: "aadhaar_verified", value: verified } } as any);
    onChange({ target: { name: "aadhaar_number", value: masked } } as any);
    dispatch(
      showToast({
        message: response.message || "Aadhaar details saved successfully.",
        type: "success",
      }),
    );
    await navigateNext();
  };

  const handleUploadAadhaar = async (verifyOtp = false) => {
    if (requestInFlight.current || hasNavigatedRef.current || isLoadingStepData)
      return;
    const cleanNumber = data.aadhaar_number?.replace(/\D/g, "") || "";
    const fail = (message: string) => {
      if (verifyOtp) setOtpError(message);
      else setAadhaarError(message);
      dispatch(showToast({ message, type: "error" }));
    };
    if (
      !data.aadhaar_number ||
      data.aadhaar_number.includes("*") ||
      cleanNumber.length !== 12
    ) {
      fail("Please enter a valid 12-digit Aadhaar number.");
      return;
    }
    if (!data.aadhaar_consent) {
      fail("Please provide Aadhaar submission consent.");
      return;
    }
    if (!data.aadhaar_name_as_per_pan?.trim()) {
      fail("Please enter your name as per PAN.");
      return;
    }
    if (data.aadhaar_date_of_birth?.replace(/\D/g, "").length !== 8) {
      fail("Please enter your date of birth (DD/MM/YYYY).");
      return;
    }
    if (!phoneNumber) {
      fail("Phone number not found. Please verify your mobile again.");
      return;
    }
    if (!aadhaarDoc || !isPdf(aadhaarDoc)) {
      setDocError("Please upload your Aadhaar card as a PDF.");
      fail("Please upload your Aadhaar card as a PDF.");
      return;
    }
    const cleanOtp = otp.replace(/\D/g, "");
    if (verifyOtp && (!referenceId || cleanOtp.length !== 6)) {
      fail("Enter a valid 6-digit OTP with an active reference.");
      return;
    }

    requestInFlight.current = true;
    setAadhaarError("");
    setOtpError("");
    if (verifyOtp) setIsVerifying(true);
    else setIsSendingOtp(true);
    try {
      const response = await step3Aadhaar({
        phone: phoneNumber,
        encrypted_aadhaar: cleanNumber,
        aadhaar_consent: 1,
        adhar_doc: aadhaarDoc,
        ...(verifyOtp ? { reference_id: referenceId, otp: cleanOtp } : {}),
      }).unwrap();
      const result = response as any;
      if (result.status !== true) {
        fail(result.message || "Unable to submit Aadhaar details.");
        return;
      }
      // No OTP is skipped unless the backend expressly authorizes Step 4.
      if (canProceedWithoutOtp(result) || isVerifiedAndMayContinue(result)) {
        await finishSubmission(result, cleanNumber);
        return;
      }
      const requiresOtp =
        (result.otp_required ?? result.data?.otp_required) === true;
      const refId = String(
        result.reference_id ?? result.data?.reference_id ?? "",
      );
      if (!verifyOtp && requiresOtp && refId) {
        setReferenceId(refId);
        setOtp("");
        setSubStep("enter_otp");
        dispatch(
          showToast({
            message: result.message || "OTP required by the server.",
            type: "success",
          }),
        );
        return;
      }
      fail(
        result.message && verifyOtp
          ? result.message
          : "Aadhaar submission is not yet authorized for the next step. Please try again or contact support.",
      );
    } catch (error: unknown) {
      fail(
        readCaughtMessage(error, "data", "message") ||
          readCaughtMessage(error, "message") ||
          "Unable to submit Aadhaar details. Please try again.",
      );
    } finally {
      requestInFlight.current = false;
      setIsSendingOtp(false);
      setIsVerifying(false);
    }
  };

  const handleVerifyOTP = () => handleUploadAadhaar(true);

  // ==========================================
  // HANDLE CONTINUE (WITH DOUBLE-CLICK GUARD)
  // ==========================================
  const handleContinue = async () => {
    if (
      requestInFlight.current ||
      hasNavigatedRef.current ||
      isNavigating ||
      isLoadingStepData
    )
      return;
    if (subStep === "submitted" || subStep === "verified") {
      await navigateNext();
      return;
    }
    if (subStep === "uploaded") {
      await fetchStepData();
      return;
    }
    await handleUploadAadhaar(subStep === "enter_otp");
  };

  const handleResendOTP = async () => {
    if (requestInFlight.current) return;
    setOtp("");
    setOtpError("");
    await handleUploadAadhaar();
  };

  // ==========================================
  // CHANGE AADHAAR (RESET)
  // ==========================================
  const handleChangeAadhaar = () => {
    onChange({ target: { name: "aadhaar_verified", value: false } } as any);
    onChange({ target: { name: "aadhaar_number", value: "" } } as any);
    onChange({ target: { name: "aadhaar_consent", value: false } } as any);

    setSubStep("enter_aadhaar");
    setAadhaarDocUploaded(false);
    setReferenceId("");
    clearDocument();
    setAadhaarLast4("");
    setIsDataLoadedFromAPI(false);
    setAadhaarError("");
    setOtpError("");
    setOtp("");

    // Reset navigation guards so user can try again
    hasNavigatedRef.current = false;
    setIsNavigating(false);

    localStorage.removeItem(REFERENCE_ID_KEY);
    localStorage.removeItem(VERIFIED_AADHAAR_KEY);
  };

  // ==========================================
  // INPUT HANDLERS
  // ==========================================
  const handleAadhaarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.value.includes("*")) return;
    let value = e.target.value.replace(/\D/g, "");
    if (value.length > 12) value = value.slice(0, 12);
    let formattedValue = "";
    for (let i = 0; i < value.length; i++) {
      if (i > 0 && i % 4 === 0) formattedValue += "-";
      formattedValue += value[i];
    }
    if (isDataLoadedFromAPI) setIsDataLoadedFromAPI(false);
    setAadhaarError("");
    onChange({
      target: { name: "aadhaar_number", value: formattedValue },
    } as any);
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange({
      target: { name: "aadhaar_name_as_per_pan", value: e.target.value },
    } as any);
    setAadhaarError("");
  };

  const handleDOBChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value.replace(/[^\d]/g, "");
    if (value.length > 8) value = value.slice(0, 8);
    let formatted = "";
    if (value.length >= 2) {
      formatted = value.slice(0, 2);
      if (value.length > 2) formatted += "/" + value.slice(2, 4);
      if (value.length > 4) formatted += "/" + value.slice(4, 8);
    } else {
      formatted = value;
    }
    onChange({
      target: { name: "aadhaar_date_of_birth", value: formatted },
    } as any);
    setAadhaarError("");
  };

  const handleOtpChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 6);
    setOtp(value);
    setOtpError("");
  };

  const handleConsentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange({
      target: { name: "aadhaar_consent", value: e.target.checked },
    } as any);
  };

  // ==========================================
  // DERIVED VALUES
  // ==========================================
  const isAadhaarFromAPI = isFromAPI(data.aadhaar_number);
  const cleanAadhaar = data.aadhaar_number?.replace(/\D/g, "") || "";

  const isContinueEnabled = () => {
    if (isNavigating || isSendingOtp || isVerifying || isLoadingStepData)
      return false;
    if (subStep === "verified" || subStep === "submitted") return true;
    if (isAadhaarFromAPI) return false;
    if (subStep === "enter_otp")
      return (
        otp.replace(/\D/g, "").length === 6 && !!referenceId && !!aadhaarDoc
      );
    return (
      !!data.aadhaar_consent &&
      cleanAadhaar.length === 12 &&
      !!data.aadhaar_name_as_per_pan?.trim() &&
      data.aadhaar_date_of_birth?.replace(/\D/g, "").length === 8 &&
      !!aadhaarDoc &&
      !!phoneNumber
    );
  };

  const getButtonLabel = () => {
    if (isNavigating) return "Loading...";
    if (subStep === "verified" || subStep === "submitted") return "Continue";
    if (isSendingOtp) return "Uploading Aadhaar...";
    if (isVerifying) return "Verifying OTP...";
    if (subStep === "enter_otp") return "Verify OTP";
    return "Upload & Continue";
  };

  const shouldShowContinue = subStep === "verified" || subStep === "submitted";
  const showSavedAadhaar = shouldShowContinue || subStep === "uploaded";
  const hasError =
    (errors.aadhaar_number || aadhaarError) &&
    !isAadhaarFromAPI &&
    !shouldShowContinue;
  const displayValue = data.aadhaar_number || aadhaarLast4 || "";
  const fieldDisabled =
    isSendingOtp ||
    isVerifying ||
    isNavigating ||
    isLoadingStepData ||
    shouldShowContinue;

  // ==========================================
  // RENDER: OTP SCREEN
  // ==========================================
  const renderOtpStep = () => (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex items-center gap-2 sm:gap-3 p-3 sm:p-4 bg-blue-50/70 border border-blue-100 rounded-xl sm:rounded-2xl">
        <Smartphone className="w-4 sm:w-5 h-4 sm:h-5 text-blue-600 flex-shrink-0" />
        <div className="text-xs sm:text-sm text-blue-700 font-medium">
          Enter the OTP requested by the Aadhaar verification service.
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs sm:text-sm font-semibold text-gray-700 block">
          Enter OTP <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          inputMode="numeric"
          value={otp}
          onChange={handleOtpChange}
          placeholder="Enter 6-digit OTP"
          maxLength={6}
          autoFocus
          className={
            "w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl sm:rounded-2xl border tracking-[0.5em] text-center font-bold text-lg sm:text-xl " +
            (otpError
              ? "border-red-400 ring-2 ring-red-100"
              : "border-gray-200") +
            " bg-white focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 outline-none placeholder:text-gray-400 placeholder:tracking-normal placeholder:font-normal placeholder:text-sm"
          }
          disabled={isVerifying || isNavigating}
        />
        {otpError && (
          <p className="text-[10px] sm:text-xs text-red-500 mt-1 font-medium">
            {otpError}
          </p>
        )}
        <div className="flex items-center justify-between mt-1">
          <p className="text-[10px] sm:text-xs text-gray-400 font-medium">
            OTP is valid for 10 minutes
          </p>
          <button
            type="button"
            onClick={handleResendOTP}
            disabled={isVerifying || isSendingOtp || isNavigating}
            className="text-[10px] sm:text-xs font-semibold text-[var(--gold-deep)] hover:text-[var(--gold-dark)] disabled:opacity-50 transition-colors"
          >
            {isSendingOtp ? "Sending..." : "Resend OTP"}
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 sm:gap-4 pt-3 sm:pt-4 border-t border-gray-100">
        <button
          type="button"
          onClick={() => {
            setSubStep("enter_aadhaar");
            setOtp("");
            setOtpError("");
            setReferenceId("");
            localStorage.removeItem(REFERENCE_ID_KEY);
          }}
          disabled={isVerifying || isSendingOtp || isNavigating}
          className="w-full sm:w-auto text-center text-gray-600 hover:text-[var(--navy)] font-semibold text-xs sm:text-sm transition-colors py-2 sm:py-0 disabled:opacity-50"
        >
          ← Change Aadhaar Number
        </button>
        <button
          type="button"
          onClick={handleVerifyOTP}
          disabled={!isContinueEnabled()}
          className="w-full sm:w-auto bg-gradient-to-b from-[var(--gold)] to-[var(--gold-dark)] hover:brightness-105 active:brightness-95 text-[var(--navy)] font-semibold px-6 sm:px-8 py-2.5 sm:py-3 rounded-xl transition-all duration-200 shadow-[0_8px_20px_-6px_rgba(249,199,68,0.55)] flex items-center justify-center gap-2 text-sm sm:text-base disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isVerifying || isNavigating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {isNavigating ? "Loading next step..." : "Verifying..."}
            </>
          ) : (
            <>
              <ShieldCheck className="w-4 h-4" />
              Verify OTP
            </>
          )}
        </button>
      </div>
    </div>
  );

  // ==========================================
  // RENDER: AADHAAR FORM
  // ==========================================
  const renderAadhaarForm = () => (
    <div className="space-y-3 sm:space-y-4">
      {/* Aadhaar Number */}
      <div className="space-y-1.5">
        <label className="text-xs sm:text-sm font-semibold text-gray-700 block">
          Aadhaar Number <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          name="aadhaar_number"
          value={displayValue}
          onChange={handleAadhaarChange}
          placeholder={
            isDataLoadedFromAPI ? "****-****-****" : "XXXX-XXXX-XXXX"
          }
          maxLength={14}
          className={
            "w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl sm:rounded-2xl border tracking-wider font-medium text-sm sm:text-base " +
            (hasError
              ? "border-red-400 ring-2 ring-red-100"
              : isDataLoadedFromAPI
                ? "border-blue-400 bg-blue-50/60"
                : "border-gray-200") +
            " bg-white focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 outline-none placeholder:text-gray-400 placeholder:tracking-normal placeholder:font-normal"
          }
          disabled={fieldDisabled}
        />
        {hasError && (
          <p className="text-[10px] sm:text-xs text-red-500 mt-1 font-medium">
            {errors.aadhaar_number || aadhaarError}
          </p>
        )}
        <p className="text-[10px] sm:text-xs text-gray-400 mt-1 font-medium">
          Format: XXXX-XXXX-XXXX (12 digits)
        </p>
      </div>

      {/* Name as per PAN */}
      <div className="space-y-1.5">
        <label className="text-xs sm:text-sm font-semibold text-gray-700 flex items-center gap-1.5">
          <User className="w-3.5 h-3.5 text-gray-400" />
          Name as per PAN <span className="text-red-500">*</span>
          {isDataLoadedFromAPI && data.aadhaar_name_as_per_pan && (
            <span className="text-[10px] font-medium text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full ml-1">
              auto-filled
            </span>
          )}
        </label>
        <input
          type="text"
          name="aadhaar_name_as_per_pan"
          value={data.aadhaar_name_as_per_pan || ""}
          onChange={handleNameChange}
          placeholder="Enter full name as on PAN card"
          className="w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl sm:rounded-2xl border border-gray-200 bg-white focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 outline-none text-sm sm:text-base placeholder:text-gray-400 uppercase"
          disabled={fieldDisabled}
        />
        <p className="text-[10px] sm:text-xs text-gray-400 mt-1 font-medium">
          Must match the name on your PAN card exactly
        </p>
      </div>

      {/* Date of Birth */}
      <div className="space-y-1.5">
        <label className="text-xs sm:text-sm font-semibold text-gray-700 flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-gray-400" />
          Date of Birth <span className="text-red-500">*</span>
          {isDataLoadedFromAPI && data.aadhaar_date_of_birth && (
            <span className="text-[10px] font-medium text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full ml-1">
              auto-filled
            </span>
          )}
        </label>
        <input
          type="text"
          name="aadhaar_date_of_birth"
          value={data.aadhaar_date_of_birth || ""}
          onChange={handleDOBChange}
          placeholder="DD/MM/YYYY"
          maxLength={10}
          className="w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl sm:rounded-2xl border border-gray-200 bg-white focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 outline-none text-sm sm:text-base placeholder:text-gray-400"
          disabled={fieldDisabled}
        />
        <p className="text-[10px] sm:text-xs text-gray-400 mt-1 font-medium">
          Enter DOB exactly as on your PAN card
        </p>
      </div>

      {/* Aadhaar PDF document */}
      <div className="space-y-1.5">
        <label
          htmlFor="aadhaar-document"
          className="text-xs sm:text-sm font-semibold text-gray-700 block"
        >
          Upload Aadhaar Card <span className="text-red-500">*</span>
        </label>
        <input
          id="aadhaar-document"
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleDocumentChange}
          disabled={fieldDisabled}
          className="sr-only"
          aria-invalid={!!docError}
          aria-describedby="aadhaar-document-help"
        />
        {aadhaarDoc ? (
          <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
            <FileText className="h-5 w-5 shrink-0 text-[var(--gold-deep)]" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-gray-800">
                {aadhaarDoc.name}
              </p>
              <p className="text-xs text-gray-500">
                {(aadhaarDoc.size / 1024).toFixed(1)} KB
              </p>
            </div>
            <button
              type="button"
              onClick={clearDocument}
              disabled={fieldDisabled}
              aria-label="Remove Aadhaar document"
              className="rounded-lg p-2 text-gray-500 hover:bg-gray-200 disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={fieldDisabled}
            className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/70 p-5 text-sm font-semibold text-gray-700 hover:border-[var(--gold)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <UploadCloud className="h-6 w-6 text-[var(--gold-deep)]" />
            Choose Aadhaar PDF
          </button>
        )}
        <p id="aadhaar-document-help" className="text-xs text-gray-500">
          Accepted format: PDF.
        </p>
        {docError && (
          <p role="alert" className="text-xs font-medium text-red-500">
            {docError}
          </p>
        )}
      </div>

      {/* Consent */}
      <div className="space-y-1.5">
        <label className="flex items-start gap-2 sm:gap-3 cursor-pointer bg-gray-50/70 border border-gray-100 rounded-xl sm:rounded-2xl p-3 sm:p-4 hover:border-[var(--gold)]/30 transition-colors">
          <input
            type="checkbox"
            name="aadhaar_consent"
            checked={data.aadhaar_consent || false}
            onChange={handleConsentChange}
            disabled={fieldDisabled}
            className="mt-0.5 sm:mt-1 w-3.5 sm:w-4 h-3.5 sm:h-4 rounded border-gray-300 text-[var(--gold-deep)] focus:ring-[var(--gold)] flex-shrink-0"
          />
          <span className="text-[11px] sm:text-sm text-gray-600 leading-relaxed font-medium">
            I consent to submitting my Aadhaar details and document for identity
            verification as part of distributor registration.
          </span>
        </label>
        {errors.aadhaar_consent && (
          <p className="text-[10px] sm:text-xs text-red-500 font-medium pl-1">
            {errors.aadhaar_consent}
          </p>
        )}
      </div>

      {aadhaarError && !hasError && (
        <p role="alert" className="text-xs font-medium text-red-500">
          {aadhaarError}
        </p>
      )}
      <FormActions
        onBack={onBack}
        onSubmit={handleContinue}
        isSubmitDisabled={!isContinueEnabled()}
        isLoading={isSendingOtp || isNavigating}
        submitLabel={getButtonLabel()}
        nextLabel="Continue"
      />
    </div>
  );

  // ==========================================
  // RENDER: VERIFIED STATE
  // ==========================================
  const renderVerifiedState = () => {
    const maskedForDisplay =
      aadhaarLast4 ||
      (displayValue.includes("*") ? displayValue : "") ||
      "****-****-****";

    return (
      <div className="space-y-3 sm:space-y-4">
        <div className="flex items-center gap-3 p-3 sm:p-4 bg-emerald-50/80 border border-emerald-100 rounded-xl sm:rounded-2xl">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-100 flex items-center justify-center flex-shrink-0">
            <Fingerprint className="w-4 sm:w-5 h-4 sm:h-5 text-emerald-600" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] sm:text-xs font-semibold text-emerald-600 uppercase tracking-wide">
              {subStep === "verified"
                ? "Verified Aadhaar"
                : subStep === "uploaded"
                  ? "Aadhaar Document Uploaded"
                  : "Aadhaar Details Submitted"}
            </div>
            <div className="text-sm sm:text-base font-bold text-emerald-800 tracking-wider">
              {maskedForDisplay}
            </div>
          </div>
          <CheckCircle className="w-4 sm:w-5 h-4 sm:h-5 text-emerald-500 flex-shrink-0" />
        </div>

        {aadhaarDocUploaded && (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
            <FileText className="h-5 w-5 text-emerald-600 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-emerald-800">
                Aadhaar card already uploaded
              </p>
              <p className="text-xs text-emerald-700">
                Saved on server. No need to upload again.
              </p>
            </div>
            <CheckCircle className="h-5 w-5 text-emerald-600 shrink-0" />
          </div>
        )}
        <div className="bg-emerald-50/80 backdrop-blur-sm p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-emerald-100 text-xs sm:text-sm text-emerald-700 flex items-center gap-2 sm:gap-2.5 font-medium">
          <CheckCircle className="w-3.5 sm:w-4 h-3.5 sm:h-4 flex-shrink-0" />
          <span>
            {subStep === "verified"
              ? "Aadhaar verified successfully"
              : subStep === "uploaded"
                ? "Document saved. Waiting for the server to confirm the next step."
                : "Aadhaar details saved. Verification pending."}
            {isDataLoadedFromAPI && (
              <span className="ml-1 sm:ml-2 text-[10px] sm:text-xs text-blue-600">
                (loaded from saved data)
              </span>
            )}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 sm:gap-4 pt-3 sm:pt-4 border-t border-gray-100">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={onBack}
              disabled={isNavigating}
              className="w-full sm:w-auto text-center text-gray-600 hover:text-[var(--navy)] font-semibold text-xs sm:text-sm transition-colors py-2 sm:py-0 disabled:opacity-50"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleChangeAadhaar}
              disabled={isNavigating}
              className="w-full sm:w-auto text-center text-[10px] sm:text-xs font-semibold text-[var(--gold-deep)] hover:text-[var(--gold-dark)] underline underline-offset-2 transition-colors py-1 sm:py-0 disabled:opacity-50"
            >
              Change Aadhaar number
            </button>
          </div>
          <button
            type="button"
            onClick={handleContinue}
            disabled={isNavigating || isLoadingStepData}
            className="w-full sm:w-auto bg-gradient-to-b from-[var(--gold)] to-[var(--gold-dark)] hover:brightness-105 active:brightness-95 text-[var(--navy)] font-semibold px-6 sm:px-8 py-2.5 sm:py-3 rounded-xl transition-all duration-200 shadow-[0_8px_20px_-6px_rgba(249,199,68,0.55)] flex items-center justify-center gap-2 text-sm sm:text-base disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isNavigating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading next step...</span>
              </>
            ) : (
              <>
                <span>
                  {isLoadingStepData
                    ? "Checking..."
                    : subStep === "uploaded"
                      ? "Check status"
                      : "Continue"}
                </span>
                <svg
                  className="w-3.5 sm:w-4 h-3.5 sm:h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </>
            )}
          </button>
        </div>
      </div>
    );
  };

  // ==========================================
  // MAIN RENDER
  // ==========================================
  return (
    <>
      <div
        style={
          {
            fontFamily: theme.font,
            "--gold": theme.gold,
            "--gold-dark": theme.goldDark,
            "--gold-deep": theme.goldDeep,
            "--navy": theme.navy,
            "--navy-soft": theme.navySoft,
          } as React.CSSProperties
        }
        className="min-h-[60vh] flex items-center justify-center px-3 sm:px-4 py-6 sm:py-10"
      >
        <div className="w-full max-w-lg mx-auto">
          <div className="relative rounded-[20px] sm:rounded-[28px] bg-white/90 backdrop-blur-xl border border-[var(--navy)]/[0.06] shadow-[0_20px_60px_-15px_rgba(6,16,30,0.15)] px-4 sm:px-6 md:px-9 py-6 sm:py-8 md:py-10">
            <div className="pointer-events-none absolute inset-x-0 -top-10 flex justify-center">
              <div className="w-32 sm:w-40 h-32 sm:h-40 rounded-full bg-[radial-gradient(circle,_rgba(249,199,68,0.3)_0%,_rgba(249,199,68,0)_70%)] blur-xl" />
            </div>

            <div className="relative space-y-4 sm:space-y-5">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 sm:gap-3 mb-1">
                    <div className="w-9 sm:w-11 h-9 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[var(--gold)] via-[var(--gold-dark)] to-[var(--gold-deep)] flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(249,199,68,0.55)] flex-shrink-0">
                      <Fingerprint className="w-4 sm:w-5 h-4 sm:h-5 text-[var(--navy)]" />
                    </div>
                    <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-[var(--navy)]">
                      Aadhaar Verification
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-gray-500 font-medium">
                    Upload your Aadhaar card for identity verification
                  </p>
                  {isLoadingStepData && (
                    <div className="flex items-center justify-start gap-2 mt-2 text-xs sm:text-sm text-gray-500">
                      <Loader2 className="w-3 sm:w-4 h-3 sm:h-4 animate-spin" />
                      Loading your Aadhaar data...
                    </div>
                  )}
                  {isDataLoadedFromAPI && subStep === "verified" && (
                    <div className="mt-2 text-[10px] sm:text-xs font-semibold text-emerald-600 bg-emerald-50 py-1 px-2 sm:px-3 rounded-full inline-block">
                      ✓ Aadhaar already verified
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  disabled={
                    isNavigating ||
                    isSendingOtp ||
                    isVerifying ||
                    isLoadingStepData
                  }
                  className="group flex-shrink-0 flex items-center justify-center gap-1 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full border border-[var(--gold)]/40 bg-[#FFFBEF] text-xs sm:text-sm font-semibold text-[var(--gold-deep)] hover:bg-[var(--gold)] hover:text-[var(--navy)] hover:border-[var(--gold)] shadow-sm hover:shadow-md transition-all duration-200 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <PlusCircle className="w-3 sm:w-4 h-3 sm:h-4 transition-transform duration-300 group-hover:rotate-90" />
                  <span className="hidden xs:inline">New Registration</span>
                  <span className="xs:hidden">New</span>
                </button>
              </div>

              <InfoBox type="info" title="Why this is needed">
                Submit your Aadhaar details for distributor registration. If
                verification by OTP is required, you will be asked to enter it.
              </InfoBox>

              {showSavedAadhaar
                ? renderVerifiedState()
                : subStep === "enter_otp"
                  ? renderOtpStep()
                  : renderAadhaarForm()}
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--navy)]/70 backdrop-blur-sm px-3 sm:px-4"
          style={{ fontFamily: theme.font }}
        >
          <div className="bg-white rounded-[24px] sm:rounded-[28px] max-w-md w-full mx-2 sm:mx-4 p-5 sm:p-7 shadow-[0_30px_80px_-20px_rgba(6,16,30,0.5)] relative">
            <button
              type="button"
              onClick={() => setShowConfirmModal(false)}
              className="absolute right-3 sm:right-4 top-3 sm:top-4 text-gray-400 hover:text-[#06101E] hover:bg-gray-100 rounded-full p-1 transition-colors"
            >
              <X className="w-4 sm:w-5 h-4 sm:h-5" />
            </button>

            <div className="flex justify-center mb-3 sm:mb-4">
              <div className="w-12 sm:w-16 h-12 sm:h-16 rounded-full bg-amber-100 flex items-center justify-center ring-4 ring-amber-50">
                <AlertTriangle className="w-6 sm:w-8 h-6 sm:h-8 text-amber-600" />
              </div>
            </div>

            <h3 className="text-lg sm:text-xl font-bold text-center text-[#06101E] mb-1 sm:mb-2 tracking-tight">
              Start New Registration?
            </h3>

            <p className="text-xs sm:text-sm text-gray-500 text-center mb-4 sm:mb-6 font-medium">
              All your entered information will be discarded. This action cannot
              be undone.
            </p>

            <div className="bg-red-50 border border-red-200 rounded-xl p-2.5 sm:p-3 mb-4 sm:mb-6">
              <p className="text-[10px] sm:text-xs text-red-600 text-center font-semibold">
                Warning: Your current progress will be lost
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="w-full sm:flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-2 sm:py-2.5 rounded-xl transition-all duration-200 text-sm sm:text-base order-2 sm:order-1"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleNewRegistration}
                className="w-full sm:flex-1 bg-red-500 hover:bg-red-600 text-white font-semibold py-2 sm:py-2.5 rounded-xl transition-all duration-200 flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(239,68,68,0.5)] text-sm sm:text-base order-1 sm:order-2"
              >
                <PlusCircle className="w-3.5 sm:w-4 h-3.5 sm:h-4" />
                Yes, Start New
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AadhaarStep;
