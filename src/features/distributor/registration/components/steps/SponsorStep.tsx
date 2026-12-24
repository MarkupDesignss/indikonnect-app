// components/distributor/registration/components/steps/SponsorStep.tsx
"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  PlusCircle,
  AlertTriangle,
  X,
  Loader2,
  CheckCircle,
  Users,
  BadgeCheck,
} from "lucide-react";
import { Input } from "@/components/common/Input";
import { InfoBox } from "../InfoBox";
import { FormActions } from "../FormActions";
import { StepProps } from "../../types";
import { useAppDispatch } from "@/lib/redux/hooks";
import { showToast } from "@/lib/slices/toastSlice";
import {
  useLazyGetStepDataQuery,
  useCheckDistributorMutation,
  useStep2ExistingBaMutation,
  distributorAuthApi,
  useVerifySponsorMutation,
  useVerifyDistributorPlacementMutation,
  normalizeSponsorPhone,
  type VerifySponsorRequest,
  type VerifySponsorResponse,
  useStep2SponsorMutation,
  type VerifiedPlacement,
  type VerifyPlacementRequest,
  type VerifyPlacementResponse,
} from "@/lib/redux/api/distributor/distributorauthApis";
import authApi from "@/lib/redux/api/authApi";

const theme = {
  font: "'Inter', 'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
  gold: "#F9C744",
  goldDark: "#E6B33D",
  goldDeep: "#C9922A",
  navy: "#06101E",
  navySoft: "#0B1B2E",
};

// Main accounts may be returned with or without the -001 suffix.
// Never strip -002, -003 or other actual tracking-centre identifiers.
function mainBaId(value: string): string {
  return value.trim().toUpperCase().replace(/-001$/, "");
}

function matchesVerifiedBaId(entered: string, returned: string): boolean {
  const input = mainBaId(entered);
  const canonical = mainBaId(returned);
  return !!input && !!canonical && input === canonical;
}

function sponsorDisplayName(response: VerifySponsorResponse): string {
  const d = response.data;
  return String(
    d?.fullname_masked ||
      response.fullname_masked ||
      d?.masked_sponsor_name ||
      d?.masked_name ||
      d?.encrypted_sponsor_name ||
      d?.encrypted_name ||
      response.masked_sponsor_name ||
      response.masked_name ||
      response.encrypted_sponsor_name ||
      response.encrypted_name ||
      d?.sponsor_name ||
      d?.distributor_name ||
      d?.name ||
      d?.full_name ||
      response.sponsor_name ||
      response.distributor_name ||
      response.name ||
      response.full_name ||
      "",
  );
}

function errorMessage(error: unknown, fallback: string): string {
  const e = error as
    | {
        data?: {
          message?: string;
          error?: string;
          errors?: Record<string, string[] | string>;
        };
        message?: string;
      }
    | undefined;
  const fields = e?.data?.errors;
  const first = fields && Object.values(fields)[0];
  return (
    (Array.isArray(first) ? first[0] : first) ||
    e?.data?.message ||
    e?.data?.error ||
    e?.message ||
    fallback
  );
}

// Only an explicit boolean flag from the verify-placement response permits retry.
const PLACEMENT_RETRY_DELAYS = [1000, 2000, 4000] as const;

function isRetryablePlacementError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const body = (error as { data?: unknown }).data;
  return (
    typeof body === "object" &&
    body !== null &&
    (body as { retryable?: unknown }).retryable === true
  );
}

async function verifyPlacementWithRetry(
  call: () => Promise<VerifyPlacementResponse>,
  onRetry: (attempt: number) => void,
  isActive: () => boolean,
  wait: (ms: number) => Promise<void> = (ms) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<VerifyPlacementResponse> {
  for (let attempt = 0; ; attempt++) {
    if (!isActive()) throw new Error("Placement verification cancelled.");
    try {
      const response = await call();
      // Stop immediately on success, non-retryable failure or exhausted retries.
      if (
        response.status === true ||
        response.retryable !== true ||
        attempt >= PLACEMENT_RETRY_DELAYS.length
      ) {
        return response;
      }
    } catch (error) {
      // RTK Query .unwrap() rejects non-2xx responses; inspect their JSON body.
      if (
        !isRetryablePlacementError(error) ||
        attempt >= PLACEMENT_RETRY_DELAYS.length
      ) {
        throw error;
      }
    }
    if (!isActive()) throw new Error("Placement verification cancelled.");
    onRetry(attempt + 1);
    await wait(PLACEMENT_RETRY_DELAYS[attempt]!);
  }
}

export const SponsorStep: React.FC<
  StepProps & {
    onExistingBaSaved?: (ba: string) => void;
  }
> = ({
  onExistingBaSaved,
  data,
  errors,
  onChange,
  onNext,
  onBack,
  onBackToMobile,
}) => {
  const dispatch = useAppDispatch();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [subStep, setSubStep] = useState<1 | 2>(1);
  const [verifiedSponsor, setVerifiedSponsor] = useState<{
    request: VerifySponsorRequest;
    name: string;
    expansionToken?: string;
    placementAccessToken?: string;
  } | null>(null);
  const [placementError, setPlacementError] = useState("");
  const [placementRetryAttempt, setPlacementRetryAttempt] = useState(0);
  const placementActiveRef = useRef(true);
  useEffect(() => {
    placementActiveRef.current = true;
    return () => {
      placementActiveRef.current = false;
    };
  }, []);
  const [baId, setBaId] = useState("");
  // Set only after check-distributor accepts the BA ID.
  const [existingBa, setExistingBa] = useState<{
    baId: string;
    name: string;
    phone: string;
  } | null>(null);
  const [baIdError, setBaIdError] = useState("");
  const [preferredBaId, setPreferredBaId] = useState("");
  const [verified, setVerified] = useState<VerifiedPlacement | null>(null);
  const [verifiedRequest, setVerifiedRequest] =
    useState<VerifyPlacementRequest | null>(null);
  const [trackingCentre, setTrackingCentre] = useState("");
  const [placementLeg, setPlacementLeg] = useState("");
  const savedSelection = useRef({ centre: "", leg: "" });
  const [sponsorError, setSponsorError] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  // Sponsor entry is controlled locally, not by saved registration data.
  const [sponsorInput, setSponsorInput] = useState("");
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [operation, setOperation] = useState<
    "check" | "verify-sponsor" | "verify-placement" | "save" | null
  >(null);
  const operationRef = useRef(false);
  const hasNavigatedRef = useRef(false);
  const [hydrating, setHydrating] = useState(true);
  const [completeExistingBa] = useStep2ExistingBaMutation();
  const [getStepData, { isLoading: isLoadingStepData }] =
    useLazyGetStepDataQuery();
  const [checkDistributor] = useCheckDistributorMutation();
  const [verifySponsor] = useVerifySponsorMutation();
  const [verifyPlacement] = useVerifyDistributorPlacementMutation();
  const [completeStep2] = useStep2SponsorMutation();

  const sponsorId = mainBaId(sponsorInput);
  const preferredId = mainBaId(preferredBaId);
  // BA ID bhara ho toh Sponsor ID ki entry band rahegi.
  const hasBaId = !!baId.trim();
  const isExistingBa =
    !!existingBa &&
    existingBa.phone === phoneNumber &&
    existingBa.baId === mainBaId(baId);
  const sponsorValid =
    !!verifiedSponsor &&
    verifiedSponsor.request.phone === phoneNumber &&
    verifiedSponsor.request.sponsor_id === sponsorId;
  const placementValid =
    sponsorValid &&
    !!verified &&
    !!verifiedRequest &&
    verifiedRequest.phone === phoneNumber &&
    verifiedRequest.sponsor_id === sponsorId &&
    verifiedRequest.preferred_placement_ba_id === preferredId;
  const centres = placementValid ? verified?.tracking_centres || [] : [];
  const selectedCentre = centres.find(
    (centre) => centre.value === trackingCentre,
  );
  const sides = selectedCentre?.placement_sides || [];
  const selectedSide = sides.find((side) => side.value === placementLeg);
  const busy = !!operation || isNavigating || hydrating || isLoadingStepData;
  const baIdLoading = operation === "check";
  const sponsorLoading = operation === "verify-sponsor";
  const placementLoading = operation === "verify-placement";
  const isSubmitting = operation === "save";

  const updateField = (name: string, value: string) => {
    onChange({
      target: { name, value },
    } as React.ChangeEvent<HTMLInputElement>);
  };
  const toast = (message: string, type: "success" | "error") =>
    dispatch(showToast({ message, type }));

  const clearPlacement = () => {
    setVerified(null);
    setVerifiedRequest(null);
    setTrackingCentre("");
    setPlacementLeg("");
    setPlacementError("");
    savedSelection.current = { centre: "", leg: "" };
  };

  const clearSponsor = () => {
    setVerifiedSponsor(null);
    setValidationAttempted(false);
    setSponsorError("");
    setSubStep(1);
    clearPlacement();
    setPreferredBaId("");
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setHydrating(true);
      clearSponsor();
      setSponsorInput("");
      setBaId("");
      setExistingBa(null);
      setBaIdError("");
      updateField("sponsor_id", "");
      setPhoneNumber("");
      const email =
        data.email || localStorage.getItem("distributor_email") || "";
      try {
        if (!email) return;
        // Preserve the existing getStepData contract: email is passed as phone.
        const response = await getStepData({
          step: "2",
          phone: email,
        }).unwrap();
        if (!active || !response.status || !response.step_data?.user) return;
        const user = response.step_data.user;
        if (user.phone) {
          const phone = normalizeSponsorPhone(user.phone);
          if (phone) {
            setPhoneNumber(phone);
            localStorage.setItem("distributor_verified_phone", phone);
            localStorage.setItem("distributor_mobile", phone);
          }
        }
        // Existing users: the server only accepts their saved BA ID, so prefill it.
        const saved = user as { draft_ba_id?: string; distributor_id?: string };
        const savedBa = saved.draft_ba_id || saved.distributor_id;
        if (savedBa) setBaId(mainBaId(String(savedBa)));
        // Do not restore saved sponsor or placement.
      } catch {
        // A missing saved step must not block fresh registration.
      } finally {
        if (active) setHydrating(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.email]);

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
    ];
    itemsToRemove.forEach((item) => localStorage.removeItem(item));
    sessionStorage.removeItem("distributor_placement_access_token");
    clearSponsorRelatedLocalStorage();
    try {
      dispatch(distributorAuthApi.util.resetApiState());
      dispatch(authApi.util.resetApiState());
    } catch (error) {
      console.error("Error resetting API:", error);
    }
  };

  const handleNewRegistration = () => {
    if (operationRef.current || busy) return;
    clearAllRegistrationData();
    setShowConfirmModal(false);
    if (onBackToMobile) onBackToMobile();
  };

  // ==========================================
  // CLEAR SPONSOR LOCAL STORAGE
  // ==========================================
  const clearSponsorRelatedLocalStorage = () => {
    const sponsorRelatedKeys = [
      "distributor_sponsor_id",
      "distributor_sponsor_name",
      "sponsor_id",
      "sponsor_name",
      "distributor_step2_data",
      "distributor_step_2",
    ];
    sponsorRelatedKeys.forEach((key) => localStorage.removeItem(key));
  };

  const handleBaIdChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (busy) return;
    const value = e.target.value;
    setBaId(value);
    setBaIdError("");
    setExistingBa(null);
    // BA ID likhte hi pehle se bhara/verified sponsor hata do.
    if (value.trim() || existingBa) {
      clearSponsor();
      setSponsorInput("");
      updateField("sponsor_id", "");
      updateField("sponsor_name", "");
    }
  };

  // Check BA displays the masked name. Continue saves the draft.
  const handleCheckBaId = async () => {
    const id = mainBaId(baId);
    if (busy || operationRef.current || !phoneNumber || !id) return;
    if (!/^[A-Z0-9]+$/.test(id)) {
      setBaIdError("Enter a valid main BA ID.");
      return;
    }
    operationRef.current = true;
    setOperation("check");
    setBaIdError("");
    setExistingBa(null);
    clearSponsor();
    setSponsorInput("");
    updateField("sponsor_id", "");
    updateField("sponsor_name", "");
    try {
      const response = await checkDistributor({
        distributor_id: id,
      }).unwrap();
      // Existing BA never calls verify-sponsor or verify-placement.
      // Accept both response shapes: top-level (lookupExistingBaName) and data.*
      const result = response as unknown as {
        status?: boolean | string;
        success?: boolean;
        message?: string;
        distributor_id?: string;
        ba_id?: string;
        fullname_masked?: string | null;
        data?: {
          distributor_id?: string;
          ba_id?: string;
          fullname_masked?: string | null;
        };
      };
      if (!(
        result.status === true ||
        result.status === "success" ||
        result.success === true
      )) {
        throw new Error(result.message || "BA ID could not be verified.");
      }
      // Do not compare sponsor_id: it can be the BA's sponsor, not the BA itself.
      const returnedId =
        result.distributor_id ||
        result.ba_id ||
        result.data?.ba_id ||
        result.data?.distributor_id;
      if (returnedId && !matchesVerifiedBaId(id, returnedId)) {
        throw new Error("The verified BA ID does not match your entry.");
      }
      setExistingBa({
        baId: id,
        // Masked name only; never show the full name here.
        name: result.fullname_masked || result.data?.fullname_masked || "",
        phone: phoneNumber,
      });
      setSubStep(2);
      toast("BA ID verified successfully.", "success");
    } catch (error) {
      const message = errorMessage(
        error,
        "Failed to verify BA ID. Please try again.",
      );
      setBaIdError(message);
      toast(message, "error");
    } finally {
      setOperation(null);
      operationRef.current = false;
    }
  };

  const handleSponsorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (busy) return;
    clearSponsor();
    const value = e.target.value.replace(/-001$/i, "");
    setSponsorInput(value);
    updateField("sponsor_id", value);
  };

  const handlePreferredChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (busy) return;
    clearPlacement();
    setPreferredBaId(e.target.value.replace(/-001$/i, ""));
  };

  // Step 2.1: verify sponsor without submitting the registration step.
  const handleVerifySponsor = async () => {
    if (busy || operationRef.current || !phoneNumber || !sponsorId) return;
    operationRef.current = true;
    setOperation("verify-sponsor");
    setSponsorError("");
    setVerifiedSponsor(null);
    // Existing saved placement can be reverified only after sponsor succeeds.
    const previous = {
      centre: trackingCentre || savedSelection.current.centre,
      leg: placementLeg || savedSelection.current.leg,
    };
    clearPlacement();
    savedSelection.current = previous;
    updateField("sponsor_name", "");
    const request: VerifySponsorRequest = {
      phone: phoneNumber,
      sponsor_id: sponsorId,
    };
    try {
      const response = await verifySponsor(request).unwrap();
      if (!(
        response.status === true ||
        response.status === "success" ||
        response.success === true
      )) {
        throw new Error(response.message || "Sponsor verification failed.");
      }
      const returnedId = response.data?.sponsor_id || response.sponsor_id;
      if (returnedId && !matchesVerifiedBaId(sponsorId, returnedId)) {
        throw new Error("The verified Sponsor ID does not match your entry.");
      }
      const name = sponsorDisplayName(response);
      setVerifiedSponsor({
        request,
        name,
        expansionToken:
          response.data?.expansion_token || response.expansion_token,
        placementAccessToken:
          response.data?.placement_access_token ||
          response.placement_access_token,
      });
      updateField("sponsor_name", name);
      toast(response.message || "Sponsor verified successfully.", "success");
    } catch (error) {
      const message = errorMessage(
        error,
        "Unable to verify sponsor. Please try again.",
      );
      setSponsorError(message);
      toast(message, "error");
    } finally {
      setValidationAttempted(true);
      setOperation(null);
      operationRef.current = false;
    }
  };

  // Step 2.2: verify the manually entered preferred placement BA ID.
  const handleVerify = async () => {
    if (busy || operationRef.current || hasNavigatedRef.current) return;
    if (!sponsorValid || !phoneNumber || !sponsorId || !preferredId) {
      const message =
        "Verified phone, Sponsor ID and Preferred Placement BA ID are required.";
      setPlacementError(message);
      toast(message, "error");
      return;
    }
    const request: VerifyPlacementRequest = {
      phone: phoneNumber,
      sponsor_id: sponsorId,
      preferred_placement_ba_id: preferredId,
      ...(verifiedSponsor?.expansionToken
        ? { expansion_token: verifiedSponsor.expansionToken }
        : {}),
      ...(verifiedSponsor?.placementAccessToken
        ? { placement_access_token: verifiedSponsor.placementAccessToken }
        : {}),
    };
    operationRef.current = true;
    setOperation("verify-placement");
    setPlacementRetryAttempt(0);
    const previous = {
      centre: trackingCentre || savedSelection.current.centre,
      leg: placementLeg || savedSelection.current.leg,
    };
    clearPlacement();
    try {
      const response = await verifyPlacementWithRetry(
        () => verifyPlacement(request).unwrap(),
        setPlacementRetryAttempt,
        () => placementActiveRef.current,
      );
      if (!placementActiveRef.current) return;
      const result = response.data;
      if (response.status !== true) {
        throw new Error(response.message || "Placement verification failed.");
      }
      // A successful HTTP/API response must still contain valid placement data.
      // Never use a success message as a frontend validation error.
      if (
        !result ||
        typeof result.sponsor_id !== "string" ||
        typeof result.preferred_placement_ba_id !== "string" ||
        !result.sponsor_id.trim() ||
        !result.preferred_placement_ba_id.trim() ||
        !Array.isArray(result.tracking_centres) ||
        result.tracking_centres.some(
          (centre) =>
            !centre ||
            typeof centre.value !== "string" ||
            !Array.isArray(centre.placement_sides),
        )
      ) {
        throw new Error(
          "The server returned incomplete placement details. Please verify again.",
        );
      }
      if (!matchesVerifiedBaId(request.sponsor_id, result.sponsor_id)) {
        throw new Error("The verified Sponsor ID does not match your entry.");
      }
      if (
        !matchesVerifiedBaId(
          request.preferred_placement_ba_id,
          result.preferred_placement_ba_id,
        )
      ) {
        throw new Error(
          "The verified Preferred Placement BA ID does not match your entry.",
        );
      }
      setVerified(result);
      setVerifiedRequest(request);
      // Keep sponsor_name from Step 2.1; placement name belongs to Step 2.2.
      const previousCentre = result.tracking_centres.find(
        (centre) => centre.value === previous.centre,
      );
      if (previousCentre) {
        setTrackingCentre(previousCentre.value);
        if (
          previousCentre.placement_sides.some(
            (side) => side.value === previous.leg,
          )
        )
          setPlacementLeg(previous.leg);
      }
      toast(
        response.message || "Distributor verified successfully.",
        "success",
      );
    } catch (error) {
      if (!placementActiveRef.current) return;
      const message = errorMessage(
        error,
        "Placement verification failed. Please try again.",
      );
      setPlacementError(message);
      toast(message, "error");
    } finally {
      if (placementActiveRef.current) {
        setPlacementRetryAttempt(0);
        setOperation(null);
      }
      operationRef.current = false;
    }
  };

  const isContinueEnabled = () =>
    !busy &&
    !!phoneNumber &&
    (isExistingBa ||
      (sponsorValid &&
        (subStep === 1 ||
          (placementValid && !!selectedCentre && !!selectedSide))));

  // Existing BA: skip sponsor/placement and go straight to KYC.
  const handleExistingBaNext = async () => {
    if (!existingBa) return;
    operationRef.current = true;
    setOperation("save");
    setPlacementError("");
    try {
      const response = await completeExistingBa({
        phone: phoneNumber,
        ba_id: existingBa.baId,
      }).unwrap();
      // Only status and next_step decide the redirect. distributor_id: null or
      // ba_linked: false must not block an existing BA.
      if (response.status !== true || Number(response.next_step) !== 3) {
        throw new Error(response.message || "Unable to continue to KYC.");
      }
      const draft = response as unknown as {
        ba_id?: string;
        is_existing_ba?: boolean;
        registration_type?: string;
      };
      if (
        draft.is_existing_ba === false ||
        (draft.registration_type && draft.registration_type !== "migration") ||
        (draft.ba_id && !matchesVerifiedBaId(existingBa.baId, draft.ba_id))
      ) {
        throw new Error("The saved BA does not match this registration.");
      }
      clearSponsorRelatedLocalStorage();
      hasNavigatedRef.current = true;
      setIsNavigating(true);
      toast(
        response.message || "BA ID verified. Continue with KYC.",
        "success",
      );
      if (onExistingBaSaved) onExistingBaSaved(existingBa.baId);
      else onNext();
    } catch (error) {
      const message = errorMessage(
        error,
        "Unable to continue to KYC. Please try again.",
      );
      setPlacementError(message);
      toast(message, "error");
    } finally {
      setOperation(null);
      operationRef.current = false;
    }
  };

  // FINAL SAVE: only successful step2-sponsor response can advance to Step 3.
  const handleNext = async () => {
    if (operationRef.current || !isContinueEnabled() || hasNavigatedRef.current)
      return;
    if (subStep === 1) {
      setSubStep(2);
      return;
    }
    if (isExistingBa) {
      await handleExistingBaNext();
      return;
    }
    if (
      operationRef.current ||
      hasNavigatedRef.current ||
      !isContinueEnabled() ||
      !verified ||
      !selectedCentre ||
      !selectedSide
    )
      return;
    operationRef.current = true;
    setOperation("save");
    setPlacementError("");
    try {
      const response = await completeStep2({
        phone: phoneNumber,
        sponsor_id: mainBaId(verified.sponsor_id),
        preferred_placement_ba_id: mainBaId(verified.preferred_placement_ba_id),
        placement_tracking_centre: selectedCentre.value,
        placement_leg: selectedSide.value,
      }).unwrap();
      if (!(
        response.status === true ||
        response.status === "success" ||
        response.success === true
      )) {
        throw new Error(response.message || "Unable to complete Step 2.");
      }
      clearSponsorRelatedLocalStorage();
      hasNavigatedRef.current = true;
      setIsNavigating(true);
      toast(response.message || "Step 2 completed successfully.", "success");
      onNext();
    } catch (error) {
      const message = errorMessage(
        error,
        "Unable to complete Step 2. Please try again.",
      );
      setPlacementError(message);
      toast(message, "error");
    } finally {
      setOperation(null);
      operationRef.current = false;
    }
  };

  const isCheckButtonDisabled =
    busy || !phoneNumber || !mainBaId(baId) || isExistingBa;
  const selectClass =
    "w-full h-12 sm:h-14 rounded-xl border border-gray-200 bg-white px-3 text-sm sm:text-base text-black focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 disabled:opacity-60";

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
                      <Users className="w-4 sm:w-5 h-4 sm:h-5 text-[var(--navy)]" />
                    </div>
                    <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-[var(--navy)]">
                      {isExistingBa
                        ? "Existing BA Verification"
                        : subStep === 1
                          ? "Sponsor Verification"
                          : "Preferred Placement"}
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-gray-500 font-medium">
                    {isExistingBa
                      ? "Continue to KYC with your existing BA ID"
                      : subStep === 1
                        ? "Identify who introduced you to the network"
                        : "Choose your preferred position in the sponsor network"}
                  </p>
                  {isLoadingStepData && (
                    <div className="flex items-center justify-start gap-2 mt-2 text-xs sm:text-sm text-gray-500">
                      <Loader2 className="w-3 sm:w-4 h-3 sm:h-4 animate-spin" />
                      Loading your registration phone...
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  disabled={busy}
                  className="group flex-shrink-0 flex items-center justify-center gap-1 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full border border-[var(--gold)]/40 bg-[#FFFBEF] text-xs sm:text-sm font-semibold text-[var(--gold-deep)] hover:bg-[var(--gold)] hover:text-[var(--navy)] hover:border-[var(--gold)] shadow-sm hover:shadow-md transition-all duration-200 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <PlusCircle className="w-3 sm:w-4 h-3 sm:h-4" />
                  <span className="hidden xs:inline">New Registration</span>
                  <span className="xs:hidden">New</span>
                </button>
              </div>

              <div
                className="grid grid-cols-2 gap-2"
                aria-label="Step 2 progress"
              >
                {([1, 2] as const).map((step) => (
                  <button
                    key={step}
                    type="button"
                    disabled={
                      busy || (step === 2 && !sponsorValid && !isExistingBa)
                    }
                    onClick={() => setSubStep(step)}
                    aria-current={subStep === step ? "step" : undefined}
                    className={`rounded-xl border p-3 text-left text-xs font-semibold transition-colors disabled:opacity-50 ${subStep === step ? "border-[var(--gold)] bg-[#FFFBEF] text-[var(--navy)]" : "border-gray-200 bg-white text-gray-600"}`}
                  >
                    <span className="block text-sm">Step 2.{step}</span>
                    {step === 1
                      ? isExistingBa
                        ? "BA Verification"
                        : "Sponsor Verification"
                      : isExistingBa
                        ? "Continue to KYC"
                        : "Preferred Placement"}
                    {((step === 1 && (sponsorValid || isExistingBa)) ||
                      (step === 2 && placementValid)) && (
                      <CheckCircle className="mt-1 h-4 w-4 text-emerald-600" />
                    )}
                  </button>
                ))}
              </div>
              <InfoBox type="info" title="Why this is needed">
                {isExistingBa
                  ? "Your BA ID is verified. Next: Aadhaar, PAN and bank verification."
                  : subStep === 1
                    ? "Verify your sponsor before selecting a placement."
                    : "Enter a preferred BA ID within your sponsor network, verify it, and select an available tracking centre and placement side."}
              </InfoBox>

              <div className="space-y-3 sm:space-y-4">
                {subStep === 1 && (
                  <>
                    {/* BA ID (OPTIONAL) */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-gray-700">
                          BA ID
                        </label>
                        <span className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                          OPTIONAL
                        </span>
                      </div>

                      <div className="flex gap-2">
                        <div className="flex-1">
                          <Input
                            name="ba_id"
                            value={baId}
                            onChange={handleBaIdChange}
                            error={baIdError}
                            placeholder="Enter your BA ID"
                            disabled={busy}
                            className={`w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 text-sm sm:text-base ${
                              isExistingBa
                                ? "border-emerald-400 bg-emerald-50/60"
                                : baIdError
                                  ? "border-red-400 bg-red-50/60"
                                  : ""
                            }`}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={handleCheckBaId}
                          disabled={isCheckButtonDisabled}
                          className="h-12 sm:h-14 px-3 sm:px-5 rounded-xl font-semibold text-sm sm:text-base bg-[var(--navy)] text-white hover:bg-[var(--navy-soft)] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 flex items-center gap-2 whitespace-nowrap"
                        >
                          {baIdLoading ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Checking...</span>
                            </>
                          ) : isExistingBa ? (
                            <>
                              <CheckCircle className="w-4 h-4" />
                              <span>Verified</span>
                            </>
                          ) : (
                            <>
                              <BadgeCheck className="w-4 h-4" />
                              <span>Check</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {!phoneNumber && (
                      <p role="alert" className="text-sm text-amber-700">
                        Phone number not found. Please go back and verify your
                        mobile.
                      </p>
                    )}

                    {!isExistingBa && (
                      <>
                        {/* SPONSOR ID (MANDATORY) */}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <label className="text-sm font-medium text-gray-700">
                              Sponsor ID
                            </label>
                            <span className="text-[10px] font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                              REQUIRED
                            </span>
                          </div>

                          <Input
                            name="sponsor_id"
                            value={sponsorInput}
                            onChange={handleSponsorChange}
                            error={errors.sponsor_id}
                            placeholder="Enter your sponsor's distributor ID"
                            required
                            disabled={busy || hasBaId}
                            className={`w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 text-sm sm:text-base ${
                              sponsorValid
                                ? "border-emerald-400 bg-emerald-50/60"
                                : validationAttempted && !sponsorValid
                                  ? "border-red-400 bg-red-50/60"
                                  : ""
                            } ${busy || hasBaId ? "cursor-not-allowed opacity-60" : ""}`}
                          />
                          {hasBaId && (
                            <p className="text-xs text-gray-500">
                              Sponsor ID daalne ke liye BA ID field khali karein.
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={handleVerifySponsor}
                          disabled={busy || hasBaId || !phoneNumber || !sponsorId}
                          className="w-full h-12 rounded-xl font-semibold bg-[var(--navy)] text-white hover:bg-[var(--navy-soft)] disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2"
                        >
                          {sponsorLoading ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />{" "}
                              Verifying sponsor...
                            </>
                          ) : sponsorValid ? (
                            <>
                              <CheckCircle className="w-4 h-4" /> Sponsor
                              verified — verify again
                            </>
                          ) : (
                            <>
                              <BadgeCheck className="w-4 h-4" /> Verify Sponsor
                            </>
                          )}
                        </button>
                        {sponsorValid && verifiedSponsor && (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-1">
                            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                              <CheckCircle className="w-4 h-4" /> Sponsor
                              verified successfully
                            </p>
                            <p className="text-sm text-gray-700">
                              Sponsor ID: {sponsorId}
                            </p>
                            {verifiedSponsor.name && (
                              <p className="text-sm text-gray-700">
                                Sponsor Name: {verifiedSponsor.name}
                              </p>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
                {isExistingBa && existingBa && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-1">
                    <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                      <CheckCircle className="w-4 h-4" /> BA ID verified
                    </p>
                    <p className="text-sm text-gray-700">
                      BA ID: {existingBa.baId}
                    </p>
                    {existingBa.name && (
                      <p className="text-sm text-gray-700">
                        Name: {existingBa.name}
                      </p>
                    )}
                  </div>
                )}
                {subStep === 2 && sponsorValid && !isExistingBa && (
                  <>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                      <p className="flex items-center gap-2 font-semibold">
                        <CheckCircle className="w-4 h-4" /> Verified Sponsor:{" "}
                        {sponsorId}
                      </p>
                      {verifiedSponsor?.name && (
                        <p className="mt-1">{verifiedSponsor.name}</p>
                      )}
                    </div>
                    {/* PREFERRED PLACEMENT BA ID */}
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-gray-700">
                        Preferred Placement BA ID{" "}
                        <span className="text-red-600">*</span>
                      </label>
                      <Input
                        name="preferred_placement_ba_id"
                        value={preferredBaId}
                        onChange={handlePreferredChange}
                        placeholder="Enter preferred placement BA ID"
                        required
                        disabled={busy}
                        className="w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20"
                      />
                      <button
                        type="button"
                        onClick={handleVerify}
                        disabled={
                          busy || !phoneNumber || !sponsorValid || !preferredId
                        }
                        className="w-full h-12 rounded-xl font-semibold bg-[var(--navy)] text-white hover:bg-[var(--navy-soft)] disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2"
                      >
                        {placementLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />{" "}
                            {placementRetryAttempt > 0
                              ? `Retrying (${placementRetryAttempt}/${PLACEMENT_RETRY_DELAYS.length})...`
                              : "Verifying..."}
                          </>
                        ) : placementValid ? (
                          <>
                            <CheckCircle className="w-4 h-4" /> Verified —
                            verify again
                          </>
                        ) : (
                          <>
                            <BadgeCheck className="w-4 h-4" /> Verify Placement
                          </>
                        )}
                      </button>
                    </div>

                    {placementValid && verified && (
                      <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                        <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                          <CheckCircle className="w-4 h-4" /> Distributor
                          verified successfully
                        </div>
                        <p className="text-sm text-gray-700">
                          Placement BA ID:{" "}
                          {mainBaId(verified.preferred_placement_ba_id)}
                        </p>
                        <p className="text-sm text-gray-700">
                          Distributor Name:{" "}
                          {verified.distributor_name?.trim() ||
                            "Name unavailable"}
                        </p>
                        <div className="space-y-1">
                          <label
                            htmlFor="placement_tracking_centre"
                            className="text-sm font-medium text-gray-700"
                          >
                            Tracking Centre{" "}
                            <span className="text-red-600">*</span>
                          </label>
                          <select
                            id="placement_tracking_centre"
                            name="placement_tracking_centre"
                            value={trackingCentre}
                            disabled={busy || !centres.length}
                            onChange={(e) => {
                              setTrackingCentre(e.target.value);
                              setPlacementLeg("");
                              setPlacementError("");
                            }}
                            className={selectClass}
                          >
                            <option value="">Select tracking centre</option>
                            {centres.map((centre) => (
                              <option key={centre.value} value={centre.value}>
                                {centre.label} —{" "}
                                {centre.value === "001"
                                  ? mainBaId(centre.ba_id)
                                  : centre.ba_id}
                              </option>
                            ))}
                          </select>
                          {!centres.length && (
                            <p className="text-sm text-amber-700">
                              No tracking centres available.
                            </p>
                          )}
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="placement_leg"
                            className="text-sm font-medium text-gray-700"
                          >
                            Placement Side{" "}
                            <span className="text-red-600">*</span>
                          </label>
                          <select
                            id="placement_leg"
                            name="placement_leg"
                            value={placementLeg}
                            disabled={busy || !selectedCentre || !sides.length}
                            onChange={(e) => {
                              setPlacementLeg(e.target.value);
                              setPlacementError("");
                            }}
                            className={selectClass}
                          >
                            <option value="">Select placement side</option>
                            {sides.map((side) => (
                              <option key={side.value} value={side.value}>
                                {side.label}
                              </option>
                            ))}
                          </select>
                          {selectedCentre && !sides.length && (
                            <p className="text-sm text-amber-700">
                              No placement sides available for this tracking
                              centre.
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
                {(subStep === 1 ? sponsorError : placementError) && (
                  <p role="alert" className="text-sm text-red-600">
                    {subStep === 1 ? sponsorError : placementError}
                  </p>
                )}

                <FormActions
                  onBack={() => {
                    if (busy || operationRef.current) return;
                    if (subStep === 2) setSubStep(1);
                    else onBack?.();
                  }}
                  onNext={handleNext}
                  isNextDisabled={!isContinueEnabled()}
                  isLoading={isSubmitting || isNavigating}
                  nextLabel={
                    isNavigating
                      ? "Loading next step..."
                      : isSubmitting
                        ? "Saving..."
                        : isExistingBa
                          ? "Continue to KYC →"
                          : subStep === 1
                            ? "Continue to Step 2.2 →"
                            : "Continue →"
                  }
                />
              </div>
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
                ⚠️ Your current progress will be lost
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="w-full sm:flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-2 sm:py-2.5 rounded-xl transition-colors duration-200 text-sm sm:text-base order-2 sm:order-1"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleNewRegistration}
                className="w-full sm:flex-1 bg-red-500 hover:bg-red-600 text-white font-semibold py-2 sm:py-2.5 rounded-xl transition-colors duration-200 flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(239,68,68,0.5)] text-sm sm:text-base order-1 sm:order-2"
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