// components/distributor/registration/DistributorRegistrationFlow.tsx

"use client";

import React, { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { useDistributorCheckStatusMutation } from "@/lib/redux/api/distributor/distributorauthApis";
import {
  distributorAuthApi,
  clearRegistrationToken,
  getRegistrationToken,
  normalizeSponsorPhone,
  useLazyGetStepDataQuery,
  useResumeRegistrationMutation,
  saveRegistrationToken,
} from "@/lib/redux/api/distributor/distributorauthApis";

import type { DistributorFormData, Step } from "./types";
import { RegistrationLayout } from "./components/steps/RegistrationLayout";
import { ProgressSteps } from "./components/ProgressSteps";
import { EmailCheckScreen } from "./components/steps/MobileCheckScreen";
import { IdentityStep } from "./components/steps/IdentityStep";
import { SponsorStep } from "./components/steps/SponsorStep";
import { KycStep } from "./components/steps/KycStep";
import { BankStep } from "./components/steps/BankStep";
import { LocationStep } from "./components/steps/LocationStep";
import { ReviewStep } from "./components/steps/ReviewStep";
import { AlertTriangle, X, RefreshCw, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/common/Button";
import { readCaughtMessage } from "@/lib/utils/readCaughtMessage";

import {
  readSavedRegistration,
  savedText,
  publicResumeHint,
  isRegistrationProofError,
  canOpenSavedStep,
  nextNavigationStep,
  previousNavigationStep,
  backendStepFor,
  backendCompletedToVisible,
  type SavedRegistration,
} from "./resume";
import { SavedStepSummary } from "./components/steps/SavedStepSummary";

// The saved BA is in step_data.user until final submission. A migration
// can complete Step 2 without any sponsor or placement fields.
function restoreBaProgress(
  snapshot: SavedRegistration,
  response: unknown,
  expectedBa: string | null,
): SavedRegistration {
  const raw = response as {
    step_data?: {
      requires_kyc_resubmission?: boolean;
      user?: {
        draft_ba_id?: string;
        distributor_id?: string;
        registration_step?: number;
      };
    };
    completed_steps?: Record<string, unknown>;
    registration_step?: number;
    requires_kyc_resubmission?: boolean;
  };
  const user = raw.step_data?.user;
  const normal = (value: unknown) =>
    String(value ?? "")
      .trim()
      .toUpperCase()
      .replace(/-001$/, "");
  const ba = normal(user?.draft_ba_id || user?.distributor_id);
  const done = raw.completed_steps;
  const step = Number(user?.registration_step ?? raw.registration_step);
  const confirmed = ba && step >= 2 && done?.step_2_sponsor === true;
  if (expectedBa && (!confirmed || ba !== normal(expectedBa))) {
    throw new Error(
      "Could not confirm your saved BA. Retry to refresh your registration.",
    );
  }
  if (
    !confirmed ||
    (!user?.draft_ba_id && !expectedBa) ||
    snapshot.next !== 1 ||
    done?.step_1_personal_info !== true
  ) {
    return snapshot;
  }

  // Visible indices: 2 KYC, 3 Bank, 4 Location, 5 Review.
  let next: SavedRegistration["next"] = 2;
  if (
    !raw.requires_kyc_resubmission &&
    !raw.step_data?.requires_kyc_resubmission &&
    step >= 4 &&
    done.step_3_aadhaar === true &&
    done.step_4_pan === true
  ) {
    next = 3;
    if (step >= 5 && done.step_5_bank === true) {
      next = step >= 6 && done.step_6_location === true ? 5 : 4;
    }
  }
  return { ...snapshot, next };
}

const steps: Step[] = [
  { title: "Identity", component: IdentityStep },
  { title: "Sponsor", component: SponsorStep },
  { title: "KYC", component: KycStep },
  { title: "Bank", component: BankStep },
  { title: "Location", component: LocationStep },
  { title: "Review", component: ReviewStep },
];

const emptyForm = (): DistributorFormData => ({
  full_name: "",
  date_of_birth: "",
  email: "",
  mobile: "",
  password: "",
  confirm_password: "",
  sponsor_id: "",
  placement_leg: "auto",
  email_verified: false,
  mobile_verified: false,
  aadhaar_number: "",
  aadhaar_consent: false,
  aadhaar_verified: false,
  pan_number: "",
  pan_verified: false,
  bank_account_holder_name: "",
  bank_account_number: "",
  bank_confirm_account_number: "",
  bank_ifsc_code: "",
  bank_name: "",
  bank_branch: "",
  bank_account_type: "savings",
  bank_verified: false,
  location_consent: false,
  location_verified: false,
  terms_accepted: false,
  agreement_accepted: false,
  code_of_conduct_accepted: false,
  account_type: "distributor",
  bank_title: "",
  bank_entity_type: "",
});

export const DistributorRegistrationFlow: React.FC = () => {
  const dispatch = useDispatch();
  const [currentStep, setCurrentStep] = useState(-1);
  const [manualProgress, setManualProgress] = useState<{
    view: number;
    unlocked: number;
    submitted: boolean;
  } | null>(null);
  const [manualNavigation, setManualNavigation] = useState<{
    step: number;
  } | null>(null);
  const onManualProgress = React.useCallback(
    (view: number, unlocked: number, submitted: boolean) =>
      setManualProgress({ view, unlocked, submitted }),
    [],
  );
  useEffect(() => {
    if (currentStep !== 2) {
      setManualProgress(null);
      setManualNavigation(null);
    }
  }, [currentStep]);
  const [restoring, setRestoring] = useState(true);
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const [restoreError, setRestoreError] = useState("");
  const [saved, setSaved] = useState<SavedRegistration | null>(null);
  const pendingExistingBa = useRef<string | null>(null);
  const navigationTarget = useRef<number | null>(null);
  const statusLookupPending = useRef(false);
  const recoveryTarget = useRef<number | null>(null);
  const [recoverySelection, setRecoverySelection] = useState<number | null>(
    null,
  );
  const selectRecoveryStep = (index: number | null) => {
    recoveryTarget.current = index;
    setRecoverySelection(index);
  };
  const progressTopRef = useRef<HTMLDivElement>(null);
  const [resumeHint, setResumeHint] = useState<number | null>(null);
  const hintRef = useRef<number | null>(null);
  const updateHint = (hint: number | null) => {
    hintRef.current = hint;
    setResumeHint(hint);
  };
  const checkInFlight = useRef(false);
  const resumeInFlight = useRef(false);
  const [loadSavedStep] = useLazyGetStepDataQuery();
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [statusType, setStatusType] = useState<"success" | "error" | "info">(
    "info",
  );
  const [emailError, setEmailError] = useState("");
  const [showNewRegistrationModal, setShowNewRegistrationModal] =
    useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [navigationError, setNavigationError] = useState("");
  const leavingRegistration = useRef(false);

  // ✅ NEW: checkResponse state — EmailCheckScreen ko pass karne ke liye
  const [checkResponse, setCheckResponse] = useState<any>(null);

  const [checkStatus] = useDistributorCheckStatusMutation();
  const [
    authenticateResume,
    { isLoading: resumeBusy, reset: resetResumeMutation },
  ] = useResumeRegistrationMutation();
  const [resumePassword, setResumePassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [recoveringContacts, setRecoveringContacts] = useState(false);

  const [formData, setFormData] = useState<DistributorFormData>(() =>
    emptyForm(),
  );

  const [errors, setErrors] = useState<Record<string, string>>({});

  const totalSteps = steps.length;
  // -1: email lookup; -2: session recovery (not a registration step).

  // The layout scrolls internally; reset the viewport when a new step opens.
  useEffect(() => {
    if (
      !restoring &&
      !restoreError &&
      (currentStep >= 0 || currentStep === -2)
    ) {
      progressTopRef.current?.scrollIntoView({
        block: "start",
        behavior: "auto",
      });
    }
  }, [currentStep, resumeHint, restoring, restoreError]);

  // The public status is a navigation hint only. All saved data comes from an authenticated GET.
  useEffect(() => {
    let active = true;
    const token = getRegistrationToken();
    const lookup = (sessionStorage.getItem("idk_resume_email") || "")
      .trim()
      .toLowerCase();
    const target = navigationTarget.current;
    const expectedBa = pendingExistingBa.current;
    const fromStatus = statusLookupPending.current;
    let pending: { abort: () => void } | undefined;
    const blockAccess = (_error: unknown) => {
      if (!active) return;
      if (getRegistrationToken() !== token) return;
      clearRegistrationToken(token);
      statusLookupPending.current = false;
      setSaved(null);
      selectRecoveryStep(target ?? hintRef.current);

      setPasswordError("");
      setRecoveringContacts(false);
      pendingExistingBa.current = null;
      navigationTarget.current = null;
      setEmail(lookup);
      setFormData({ ...emptyForm(), email: lookup });
      setErrors({});
      // On a cold reload without a known step, return to the email status check
      // rather than mislabeling an existing application as a new Step 1.
      setCurrentStep(lookup && hintRef.current !== null ? -2 : -1);
      setFormError(null);
    };
    // Cold entry without a session remains on the email lookup screen.
    // After check-status, always let the GET endpoint decide authorization.
    if (
      !lookup ||
      (!token && !fromStatus && target === null && hintRef.current === null)
    ) {
      if (lookup) setEmail(lookup);
      setRestoring(false);
      return;
    }
    setRestoring(true);
    setRestoreError("");
    const fetchStep = async (index: number) => {
      const request = loadSavedStep(
        { step: backendStepFor(index), phone: lookup },
        false,
      );
      pending = request;
      const response = await request.unwrap();
      if (
        !active ||
        leavingRegistration.current ||
        getRegistrationToken() !== token
      )
        throw new Error("Registration session changed.");
      // An email-only response must never unlock private registration data.
      if (!token)
        throw new Error(
          "Registration authorization is required to load saved details.",
        );
      const snapshot = readSavedRegistration(response);
      if (
        !snapshot ||
        savedText(snapshot.user.email).trim().toLowerCase() !== lookup ||
        !normalizeSponsorPhone(snapshot.user.phone)
      ) {
        throw new Error(
          "Saved registration response did not match the verified draft.",
        );
      }
      return restoreBaProgress(snapshot, response, expectedBa);
    };
    const restore = async () => {
      try {
        // Request the known resume destination or clicked step first.
        // Bootstrap through step 1 only if progress is unknown or the server rejects a forward step.
        const first = target ?? hintRef.current ?? 0;
        let snapshot: SavedRegistration;
        let fetched = first;
        try {
          snapshot = await fetchStep(first);
        } catch (error) {
          const e = error as {
            status?: unknown;
            data?: { current_step?: unknown };
          };
          // Only the explicit previous-step guard allows a bootstrap fallback.
          if (
            !active ||
            first === 0 ||
            e.status !== 422 ||
            !Number.isInteger(e.data?.current_step)
          )
            throw error;
          snapshot = await fetchStep(0);
          fetched = 0;
        }
        let destination =
          target === null ? snapshot.next : Math.min(target, snapshot.next);
        if (destination !== fetched) {
          snapshot = await fetchStep(destination);
          // If the draft changed during the two requests, don't render stale or mismatched data.
          if (destination > snapshot.next)
            throw new Error("Saved progress changed. Retry to reload.");
        }
        if (
          !active ||
          leavingRegistration.current ||
          getRegistrationToken() !== token
        )
          return;
        if (snapshot.next === 0 && Number(snapshot.user.registration_step) > 0)
          throw new Error(
            "Saved personal information is inconsistent. Please contact support before continuing.",
          );
        const user = snapshot.user;
        const phone = normalizeSponsorPhone(user.phone);
        pendingExistingBa.current = null;
        navigationTarget.current = null;
        statusLookupPending.current = false;
        selectRecoveryStep(null);

        sessionStorage.setItem("idk_resume_email", lookup);
        localStorage.setItem("distributor_email", lookup);
        setEmail(lookup);
        setSaved(snapshot);
        updateHint(snapshot.next > 0 ? snapshot.next : null);
        setFormData({
          ...emptyForm(),
          email: lookup,
          mobile: phone.slice(-10),
          full_name: savedText(user.full_name),
          date_of_birth: savedText(user.date_of_birth).split(/[T ]/)[0],
          email_verified: true,
          mobile_verified: true,
          sponsor_id: savedText(user.sponsor_id),
          placement_leg:
            user.placement_leg === "left" || user.placement_leg === "right"
              ? user.placement_leg
              : "auto",
          aadhaar_verified: snapshot.next >= 3,
          pan_verified: snapshot.next >= 3,
          bank_verified: snapshot.next >= 4,
          location_verified: snapshot.next >= 5,
          location_consent:
            user.location_consent_given === true ||
            user.location_consent_given === 1 ||
            user.location_consent_given === "1",
        });
        setErrors({});
        setRecoveringContacts(false);
        setCurrentStep(destination);
        setFormError(null);
      } catch (error: unknown) {
        if (!active || leavingRegistration.current) return;
        if (getRegistrationToken() !== token) {
          setSaved(null);
          setRestoreError(
            "Registration session changed. Retry or verify your contacts again.",
          );
        } else if (
          (error as { data?: { code?: string } })?.data?.code ===
          "ACCOUNT_ALREADY_REGISTERED"
        ) {
          clearRegistrationToken();
          setSaved(null);
          setFormData({ ...emptyForm(), email: lookup });
          setCheckResponse({
            exists: true,
            is_registered: true,
            user_data: null,
          });
          setStatusMessage("Registration already completed. Please sign in.");
          setStatusType("info");
          updateHint(null);
          setCurrentStep(-1);
        } else if (isRegistrationProofError(error)) blockAccess(error);
        else {
          setSaved(null);
          setRestoreError(
            readCaughtMessage(error, "data", "message") ||
              (error instanceof Error
                ? error.message
                : "Could not load your saved registration. Please retry."),
          );
        }
      } finally {
        if (active) setRestoring(false);
      }
    };
    void restore();
    return () => {
      active = false;
      pending?.abort();
    };
  }, [loadSavedStep, restoreAttempt]);

  const navigateWithSavedData = (
    target: number | null,
    authenticatedEmail?: string,
    expectedBa: string | null = null,
  ) => {
    if (leavingRegistration.current) return;
    pendingExistingBa.current = expectedBa;
    navigationTarget.current = target;
    const lookup = (
      authenticatedEmail ||
      formData.email ||
      email ||
      sessionStorage.getItem("idk_resume_email") ||
      ""
    )
      .trim()
      .toLowerCase();
    if (lookup) sessionStorage.setItem("idk_resume_email", lookup);
    setRestoring(true);
    setRestoreError("");
    setRestoreAttempt((n) => n + 1);
  };

  // ========== LOGIN / NEW REGISTRATION ==========
  // Clear browser data on this origin and discard all in-memory registration state
  // through a full document navigation. Saved server applications are not deleted.
  const clearSessionAndNavigate = (destination: string) => {
    if (leavingRegistration.current) return;
    leavingRegistration.current = true;
    setIsResetting(true);
    setNavigationError("");

    try {
      clearRegistrationToken();
      dispatch(distributorAuthApi.util.resetApiState());
      window.localStorage.clear();
      window.sessionStorage.clear();
      window.location.replace(destination);
    } catch (error) {
      leavingRegistration.current = false;
      setIsResetting(false);
      setShowNewRegistrationModal(false);
      setNavigationError("Could not reset the browser session. Please retry.");
      console.error("Registration session reset failed:", error);
    }
  };

  const handleLogin = () => {
    clearSessionAndNavigate(
      "https://distributor.indiekonnect.com/distributor/login/",
    );
  };

  const handleNewRegistration = () => {
    // Reload the current registration route, without old query/hash parameters.
    clearSessionAndNavigate(window.location.pathname);
  };

  // ========== GO BACK TO EMAIL CHECK ==========
  // Going back to email entry is not a logout. A different email is handled on submit.
  const handleBackToEmailCheck = () => {
    setResumePassword("");
    setPasswordError("");
    setRecoveringContacts(false);
    setSaved(null);
    setFormData({ ...emptyForm(), email });
    setErrors({});
    setFormError(null);
    setCheckResponse(null);
    updateHint(null);
    setRestoreError("");
    selectRecoveryStep(null);

    pendingExistingBa.current = null;
    navigationTarget.current = null;
    statusLookupPending.current = false;
    setCurrentStep(-1);
  };

  // Only an explicit action after a server access failure opens Step 1.
  const openPersonalVerification = () => {
    const lookup = (formData.email || email).trim().toLowerCase();
    if (!lookup) {
      handleBackToEmailCheck();
      return;
    }
    clearRegistrationToken();
    setSaved(null);
    setFormData({ ...emptyForm(), email: lookup });
    setErrors({});
    setFormError(
      "Recover your account once. Previously saved information will be restored after verification.",
    );
    setRecoveringContacts(true);
    setResumePassword("");
    setPasswordError("");
    setRestoreError("");

    pendingExistingBa.current = null;
    navigationTarget.current = null;
    statusLookupPending.current = false;
    setCurrentStep(0);
  };

  const handleCheckStatus = async (emailAddress: string) => {
    const lookup = emailAddress.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lookup)) {
      setEmailError("Please enter a valid email address");
      return;
    }
    if (checkInFlight.current || leavingRegistration.current) return;
    checkInFlight.current = true;
    setEmailError("");
    setIsLoading(true);
    setStatusMessage("");
    try {
      const result = await checkStatus({ email: lookup }).unwrap();
      if (leavingRegistration.current) return;
      if (!result.status && !result.success) {
        setStatusMessage(result.message || "Failed to check status");
        setStatusType("error");
        return;
      }
      setCheckResponse(result);
      if (
        result.exists &&
        Number(result.current_step) >= 7 &&
        result.is_registered !== true
      ) {
        setStatusMessage(
          "This application has reached final submission. Please contact support to confirm its status.",
        );
        setStatusType("error");
        return;
      }
      if (result.is_registered === true && result.exists === true) {
        setStatusMessage(result.message || "Distributor already registered.");
        setStatusType("success");
        return;
      }
      const previous = (sessionStorage.getItem("idk_resume_email") || "")
        .trim()
        .toLowerCase();
      // Only a known different account or a new registration clears this tab's token.
      // A localStorage hint can belong to another tab; it is not proof of ownership.
      if ((previous && previous !== lookup) || !result.exists)
        clearRegistrationToken();
      sessionStorage.setItem("idk_resume_email", lookup);
      localStorage.setItem("distributor_email", lookup);
      setEmail(lookup);
      setFormData({ ...emptyForm(), email: lookup });
      setSaved(null);
      setErrors({});
      setFormError(null);
      const hint = publicResumeHint(result);
      updateHint(hint);
      pendingExistingBa.current = null;
      navigationTarget.current = null;
      statusLookupPending.current = false;
      selectRecoveryStep(null);

      setRecoveringContacts(false);
      setPasswordError("");
      setResumePassword("");
      if (result.exists && getRegistrationToken()) {
        // Authenticated browser: GET is the only source of prefilled details.
        statusLookupPending.current = true;
        setRestoring(true);
        setRestoreError("");
        setRestoreAttempt((n) => n + 1);
      } else if (hint !== null) {
        // Another browser: authenticate once with the already-created password.
        // Email alone is a lookup, never permission to read private saved data.
        selectRecoveryStep(hint);
        setCurrentStep(-2);
      } else {
        setCurrentStep(0);
        setStatusMessage("Verify your email and mobile to continue.");
        setStatusType("info");
      }
    } catch (error: unknown) {
      const body = (
        error as {
          data?: {
            code?: string;
            is_registered?: boolean;
            exists?: boolean;
            message?: string;
          };
        }
      )?.data;
      if (
        body?.code === "ACCOUNT_ALREADY_REGISTERED" ||
        body?.is_registered === true
      ) {
        setCheckResponse({
          exists: true,
          is_registered: true,
          user_data: null,
        });
        setStatusMessage(body.message || "Already registered. Please sign in.");
        setStatusType("info");
        setCurrentStep(-1);
      } else {
        setStatusMessage(
          readCaughtMessage(error, "data", "message") ||
            "Failed to check status. Please try again.",
        );
        setStatusType("error");
      }
    } finally {
      checkInFlight.current = false;
      setIsLoading(false);
    }
  };

  const handlePasswordResume = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (
      resumeBusy ||
      resumeInFlight.current ||
      leavingRegistration.current ||
      !resumePassword
    )
      return;
    resumeInFlight.current = true;
    const lookup = email.trim().toLowerCase();
    setPasswordError("");
    try {
      const result = await authenticateResume({
        email: lookup,
        password: resumePassword,
      }).unwrap();
      if (leavingRegistration.current) return;
      if (
        !result.status ||
        !result.temp_token ||
        typeof result.current_step !== "number"
      ) {
        throw new Error("Unable to open the saved application. Please retry.");
      }
      const destination = backendCompletedToVisible(result.current_step);
      clearRegistrationToken();
      saveRegistrationToken(result.temp_token);
      sessionStorage.setItem("idk_resume_email", lookup);
      localStorage.setItem("distributor_email", lookup);
      updateHint(destination);
      setResumePassword("");
      navigateWithSavedData(recoveryTarget.current ?? null, lookup);
    } catch (error: unknown) {
      const message =
        readCaughtMessage(error, "data", "message") ||
        (error instanceof Error
          ? error.message
          : "Unable to sign in. Please try again.");
      setPasswordError(message);
    } finally {
      resumeInFlight.current = false;
      setResumePassword("");
      resetResumeMutation();
    }
  };

  // Called only when the server rejects the registration session. Discard local
  // private snapshots; after password authentication the backend restores saved stages.
  const handleRegistrationSessionRequired = () => {
    const lookup = (
      sessionStorage.getItem("idk_resume_email") ||
      formData.email ||
      email
    )
      .trim()
      .toLowerCase();
    clearRegistrationToken();
    setSaved(null);
    setManualProgress(null);
    setManualNavigation(null);
    setFormData({ ...emptyForm(), email: lookup });
    setEmail(lookup);
    setErrors({});
    setFormError(null);
    setRestoreError("");
    setRestoring(false);
    setResumePassword("");
    setPasswordError("");
    setRecoveringContacts(false);
    pendingExistingBa.current = null;
    navigationTarget.current = null;
    statusLookupPending.current = false;
    if (lookup) {
      updateHint(2);
      selectRecoveryStep(null);
      setCurrentStep(-2);
    } else {
      updateHint(null);
      selectRecoveryStep(null);
      setCurrentStep(-1);
    }
  };

  const handleClearStatus = () => {
    setStatusMessage("");
    setStatusType("info");
    setEmailError("");
    setCheckResponse(null); // ✅ NEW
  };

  // Child steps call onNext after their own server operation. Refresh the
  // saved snapshot before choosing the next screen; never invent a verification flag.
  const handleNext = () => {
    if (currentStep === 0)
      setFormData((prev) => ({ ...prev, password: "", confirm_password: "" }));
    navigateWithSavedData(
      nextNavigationStep(currentStep, saved?.next ?? currentStep),
    );
  };
  const handleResume = (step: number) => {
    if (
      (currentStep === 0 || currentStep === -2) &&
      [0, 1, 2, 3, 4, 5].includes(step)
    ) {
      updateHint(step > 0 ? step : null);
      navigateWithSavedData(recoveryTarget.current ?? null);
    }
  };
  const handleBack = () => {
    if (currentStep === 2 && manualProgress && manualProgress.view > 2) {
      setManualNavigation({ step: manualProgress.view - 1 });
      return;
    }
    navigateWithSavedData(previousNavigationStep(currentStep));
  };
  const handleStepClick = (index: number) => {
    if (restoring) return;
    if (currentStep === -2) {
      // A public progress hint permits choosing a destination only. No saved
      // personal information or registration action is unlocked before GET succeeds.
      if (
        resumeHint !== null &&
        Number.isInteger(index) &&
        index >= 0 &&
        index <= resumeHint
      ) {
        selectRecoveryStep(index);
        // Choose which saved step to open after one successful sign-in.
        // Never issue an unauthorized private-data request.
      }
      return;
    }
    if (
      currentStep === 2 &&
      manualProgress &&
      index >= 2 &&
      index <= manualProgress.unlocked
    ) {
      setManualNavigation({ step: index });
      return;
    }
    if (!canOpenSavedStep(index, currentStep, saved?.next ?? currentStep))
      return;
    navigateWithSavedData(index);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    // Changing the contact invalidates the previous public progress hint.
    if (
      name === "email" &&
      value.trim().toLowerCase() !== formData.email.trim().toLowerCase()
    ) {
      updateHint(null);
      selectRecoveryStep(null);
      setSaved(null);
      setEmail(value.trim().toLowerCase());
    }

    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));

    if (errors[name]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      });
    }
  };

  // ReviewStep performs the only real final submission and its success redirect.
  const handleSubmit = () => {
    clearRegistrationToken();
    sessionStorage.removeItem("idk_resume_email");
    setSuccessMessage("Application submitted. Await admin approval.");
  };

  const showEmailCheck = currentStep === -1;
  const recoveringSession = currentStep === -2;
  const recoveryStep =
    resumeHint === null
      ? null
      : Math.min(recoverySelection ?? resumeHint, resumeHint);
  // A public hint does not authorize mounting any registration step.
  const activeManual = currentStep === 2 ? manualProgress : null;
  const displayStep = activeManual?.view ?? currentStep;
  const unlockedStep =
    activeManual?.unlocked ?? saved?.next ?? Math.max(0, currentStep);
  const reviewingPrevious =
    !!saved && currentStep >= 0 && currentStep < saved.next;
  const progressPercent = Math.round(((displayStep + 1) / totalSteps) * 100);
  const StepComponent = currentStep >= 0 ? steps[currentStep]?.component : null;

  const registrationThemeStyle = {
    fontFamily:
      "'Inter', 'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
    "--gold": "#F9C744",
    "--gold-dark": "#E6B33D",
    "--gold-deep": "#C9922A",
    "--navy": "#06101E",
    "--navy-soft": "#0B1B2E",
  } as React.CSSProperties;

  const registrationNavigation = (
    <div className="mx-auto mb-4 w-full max-w-2xl px-1">
      {navigationError && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs sm:text-sm font-medium text-red-700"
        >
          {navigationError}
        </p>
      )}
    </div>
  );

  // Shared confirmation modal for both registration and recovery screens.
  const newRegistrationModal = showNewRegistrationModal && (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06101E]/70 backdrop-blur-sm px-3 sm:px-4 animate-in fade-in duration-200"
      style={registrationThemeStyle}
    >
      <div className="relative mx-2 w-full max-w-md rounded-[24px] sm:rounded-[28px] bg-white p-5 sm:p-7 shadow-[0_30px_80px_-20px_rgba(6,16,30,0.5)] animate-in slide-in-from-bottom-4 duration-300">
        <button
          type="button"
          onClick={() => setShowNewRegistrationModal(false)}
          className="absolute right-3 sm:right-4 top-3 sm:top-4 rounded-full p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-[#06101E]"
        >
          <X className="h-4 w-4 sm:h-5 sm:w-5" />
        </button>

        <div className="mb-3 sm:mb-4 flex justify-center">
          <div className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full bg-amber-100 ring-4 ring-amber-50">
            <AlertTriangle className="h-7 w-7 sm:h-8 sm:w-8 text-amber-600" />
          </div>
        </div>

        <h3 className="mb-1 sm:mb-2 text-center text-lg sm:text-xl font-bold tracking-tight text-[#06101E]">
          Start New Registration?
        </h3>

        <p className="mb-4 sm:mb-6 text-center text-xs sm:text-sm font-medium leading-relaxed text-gray-500">
          This clears local and session storage for this site, including the
          registration session. Saved server records are not deleted.
        </p>

        <div className="mb-4 sm:mb-6 rounded-xl border border-red-200 bg-red-50 p-3 sm:p-4">
          <div className="flex items-start gap-3">
            <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-red-500 sm:h-5 sm:w-5" />
            <div>
              <p className="text-xs sm:text-sm font-semibold text-red-700">
                This action cannot be undone
              </p>
              <p className="mt-1 text-[10px] sm:text-xs text-red-600">
                Unsaved entries will be cleared from this browser. Saved
                application details remain on the server.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:gap-3">
          <Button
            type="button"
            onClick={() => setShowNewRegistrationModal(false)}
            className="order-2 w-full flex-1 rounded-xl bg-gray-100 py-2.5 sm:py-3 text-sm font-semibold text-gray-700 transition-all duration-200 hover:bg-gray-200 sm:order-1"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleNewRegistration}
            disabled={isResetting}
            className="order-1 flex w-full flex-1 items-center justify-center gap-2 rounded-xl bg-red-500 py-2.5 sm:py-3 text-sm font-semibold text-white shadow-[0_8px_20px_-6px_rgba(239,68,68,0.35)] transition-all duration-200 hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50 sm:order-2"
          >
            {isResetting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Clearing...
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4" />
                Yes, Start New
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );

  if (restoring || restoreError)
    return (
      <RegistrationLayout showHeader={false}>
        <div className="w-full" style={registrationThemeStyle}>
          {registrationNavigation}
          {(saved || resumeHint !== null) && (
            <ProgressSteps
              steps={steps}
              currentStep={saved?.next ?? resumeHint ?? 0}
              completedThrough={(saved?.next ?? resumeHint ?? 0) - 1}
              unlockedStep={-1}
              disabled
              onStepClick={handleStepClick}
            />
          )}
          <div className="mx-auto w-full max-w-2xl rounded-[20px] sm:rounded-[28px] border border-[#06101E]/[0.06] bg-white/90 px-4 py-6 text-center text-[#06101E] shadow-[0_20px_60px_-15px_rgba(6,16,30,0.15)] backdrop-blur-xl sm:px-6 sm:py-8">
            {restoring ? (
              <p
                role="status"
                className="text-sm sm:text-base font-semibold text-[#06101E]"
              >
                Loading your saved registration…
              </p>
            ) : (
              <>
                <p
                  role="alert"
                  className="text-sm sm:text-base font-semibold text-[#06101E]"
                >
                  {restoreError}
                </p>
                <button
                  type="button"
                  className="mt-4 inline-flex items-center justify-center rounded-xl bg-[#F9C744] px-5 py-2.5 text-sm font-semibold text-[#06101E] shadow-[0_8px_20px_-6px_rgba(249,199,68,0.4)] transition-colors hover:bg-[#E6B33D]"
                  onClick={() => setRestoreAttempt((n) => n + 1)}
                >
                  Retry
                </button>
                <button
                  type="button"
                  className="ml-3 inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50"
                  onClick={handleBackToEmailCheck}
                >
                  Change email
                </button>
              </>
            )}
          </div>
          {newRegistrationModal}
        </div>
      </RegistrationLayout>
    );

  return (
    <RegistrationLayout showHeader={showEmailCheck}>
      <div className="w-full" style={registrationThemeStyle}>
        {registrationNavigation}
        {showEmailCheck ? (
          <div className="mx-auto flex min-h-[60vh] w-full items-center justify-center rounded-[20px] sm:rounded-[28px] border border-[#06101E]/[0.06] bg-white/90 px-3 py-6 shadow-[0_20px_60px_-15px_rgba(6,16,30,0.15)] backdrop-blur-xl sm:px-5 sm:py-8">
            <EmailCheckScreen
              onCheckStatus={handleCheckStatus}
              isLoading={isLoading}
              statusMessage={statusMessage}
              statusType={statusType}
              mobile={email}
              setMobile={setEmail}
              error={emailError}
              onClear={handleClearStatus}
              checkResponse={checkResponse} // ✅ NEW — modal trigger karne ke liye
            />
          </div>
        ) : recoveringSession ? (
          <div
            ref={progressTopRef}
            className="mx-auto w-full max-w-2xl scroll-mt-2"
          >
            {resumeHint !== null && recoveryStep !== null && (
              <>
                <ProgressSteps
                  steps={steps}
                  currentStep={recoveryStep}
                  completedThrough={resumeHint - 1}
                  unlockedStep={resumeHint}
                  onStepClick={handleStepClick}
                />
                <p
                  className="mt-2 text-center text-[10px] sm:text-xs font-medium text-gray-600"
                  role="status"
                >
                  Saved progress: Step {resumeHint + 1} —{" "}
                  {steps[resumeHint]?.title}
                </p>
              </>
            )}
            <section className="relative mt-5 overflow-hidden rounded-[20px] sm:rounded-[28px] border border-[#06101E]/[0.06] bg-white/90 px-4 py-6 shadow-[0_20px_60px_-15px_rgba(6,16,30,0.15)] backdrop-blur-xl sm:px-6 md:px-9 sm:py-8">
              <div className="pointer-events-none absolute inset-x-0 -top-10 flex justify-center">
                <div className="h-32 w-32 rounded-full bg-[radial-gradient(circle,_rgba(249,199,68,0.24)_0%,_rgba(249,199,68,0)_70%)] blur-xl sm:h-40 sm:w-40" />
              </div>
              <div className="relative">
                <div className="mb-1 flex items-center gap-2 sm:gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F9C744] via-[#E6B33D] to-[#C9922A] shadow-[0_8px_20px_-6px_rgba(249,199,68,0.45)] sm:h-11 sm:w-11 sm:rounded-2xl">
                    <RefreshCw className="h-4 w-4 text-[#06101E] sm:h-5 sm:w-5" />
                  </div>
                  <h2 className="text-lg font-bold tracking-tight text-[#06101E] sm:text-2xl">
                    Continue your registration
                  </h2>
                </div>
                <p className="text-xs font-medium text-gray-500 sm:text-sm">
                  Use the password you created in Personal Information. You do
                  not need to enter your saved application details again.
                </p>
                <form
                  onSubmit={handlePasswordResume}
                  className="mt-5 space-y-4 sm:mt-6"
                >
                  <div className="space-y-1">
                    <label
                      htmlFor="resume-email"
                      className="mb-1 block text-xs font-semibold text-gray-700 sm:text-sm"
                    >
                      Email address
                    </label>
                    <input
                      id="resume-email"
                      value={email}
                      readOnly
                      autoComplete="username"
                      className="h-12 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm text-gray-700 outline-none transition-all sm:h-14 sm:px-4 sm:text-base"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="resume-password"
                      className="mb-1 block text-xs font-semibold text-gray-700 sm:text-sm"
                    >
                      Registration password
                    </label>
                    <input
                      id="resume-password"
                      type="password"
                      required
                      maxLength={255}
                      value={resumePassword}
                      onChange={(e) => setResumePassword(e.target.value)}
                      autoComplete="current-password"
                      disabled={resumeBusy}
                      placeholder="Enter your registration password"
                      className="h-12 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none transition-all placeholder:text-gray-400 focus:border-[#F9C744] focus:ring-2 focus:ring-[#F9C744]/20 sm:h-14 sm:px-4 sm:text-base"
                    />
                  </div>
                  {passwordError && (
                    <p
                      role="alert"
                      className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800 sm:text-sm"
                    >
                      {passwordError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={resumeBusy || !resumePassword}
                    className="flex w-full items-center justify-center rounded-xl bg-[#F9C744] px-5 py-3 text-sm font-semibold text-[#06101E] shadow-[0_8px_20px_-6px_rgba(249,199,68,0.5)] transition-all duration-200 hover:bg-[#E6B33D] hover:shadow-[0_12px_28px_-8px_rgba(249,199,68,0.6)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {resumeBusy
                      ? "Signing in…"
                      : `Continue${recoveryStep !== null ? ` to ${steps[recoveryStep]?.title}` : " registration"}`}
                  </button>
                </form>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                  <button
                    type="button"
                    disabled={resumeBusy}
                    onClick={openPersonalVerification}
                    className="text-xs font-medium text-[#C9922A] underline underline-offset-4 transition-colors hover:text-[#06101E] sm:text-sm"
                  >
                    Recover using email and mobile
                  </button>
                  <button
                    type="button"
                    disabled={resumeBusy}
                    onClick={handleBackToEmailCheck}
                    className="text-xs font-medium text-[#C9922A] underline underline-offset-4 transition-colors hover:text-[#06101E] sm:text-sm"
                  >
                    Change email
                  </button>
                </div>
              </div>
            </section>
          </div>
        ) : (
          <>
            <div
              ref={progressTopRef}
              className="mx-auto mb-4 w-full max-w-5xl scroll-mt-2 px-1"
            >
              <ProgressSteps
                steps={steps}
                currentStep={displayStep}
                completedThrough={
                  activeManual?.submitted ? 5 : unlockedStep - 1
                }
                unlockedStep={unlockedStep}
                onStepClick={handleStepClick}
              />
              {saved && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  {currentStep > 0 && (
                    <button
                      type="button"
                      onClick={handleBack}
                      className="rounded-xl border border-gray-200 bg-white px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-gray-700 shadow-sm transition-all hover:border-[#F9C744] hover:text-[#06101E]"
                    >
                      ← Previous step
                    </button>
                  )}
                  {reviewingPrevious && (
                    <button
                      type="button"
                      onClick={() => navigateWithSavedData(saved.next)}
                      className="ml-auto rounded-xl bg-[#F9C744] px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#06101E] shadow-[0_8px_20px_-6px_rgba(249,199,68,0.4)] transition-all hover:bg-[#E6B33D]"
                    >
                      Return to Step {saved.next + 1}:{" "}
                      {steps[saved.next]?.title} →
                    </button>
                  )}
                </div>
              )}
            </div>

            <div
              className={
                currentStep === 0
                  ? "w-full"
                  : "relative mx-auto w-full max-w-5xl overflow-hidden rounded-[20px] border border-[#06101E]/[0.06] bg-white/90 px-4 py-6 shadow-[0_20px_60px_-15px_rgba(6,16,30,0.15)] backdrop-blur-xl sm:rounded-[28px] sm:px-6 sm:py-8 md:px-9 md:py-10"
              }
            >
              {currentStep !== 0 && (
                <div className="pointer-events-none absolute inset-x-0 -top-10 flex justify-center">
                  <div className="h-32 w-32 rounded-full bg-[radial-gradient(circle,_rgba(249,199,68,0.20)_0%,_rgba(249,199,68,0)_70%)] blur-xl sm:h-40 sm:w-40" />
                </div>
              )}
              <div
                className={
                  currentStep === 0
                    ? "mx-auto mb-3 flex w-full max-w-lg items-center justify-between gap-3 px-1"
                    : "relative mb-5 flex items-center justify-between gap-3 sm:mb-6"
                }
              >
                <span className="text-[10px] font-semibold text-gray-400 sm:text-xs">
                  Step {displayStep + 1} of {totalSteps}
                  {reviewingPrevious ? " · Viewing saved step" : ""}
                </span>
                <div className="flex items-center gap-2">
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#F9C744] to-[#E6B33D] transition-all duration-500"
                      style={{
                        width: `${progressPercent}%`,
                      }}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-[#C9922A] sm:text-xs">
                    {progressPercent}%
                  </span>
                </div>
              </div>

              <div className={currentStep === 0 ? "" : "relative"}>
                {formError && <ErrorMessage message={formError} />}
                {successMessage && <SuccessMessage message={successMessage} />}

                {saved && currentStep > 0 && currentStep < saved.next ? (
                  <SavedStepSummary
                    step={currentStep}
                    saved={saved}
                    onNext={handleNext}
                    onBack={currentStep > 0 ? handleBack : undefined}
                  />
                ) : currentStep === 0 ? (
                  <IdentityStep
                    key={`identity:${formData.email}:${saved ? "verified" : "new"}`}
                    data={formData}
                    errors={errors}
                    onChange={handleChange}
                    onNext={handleNext}
                    onResume={handleResume}
                    onBackToMobile={handleBackToEmailCheck}
                    verifiedDraft={!!saved}
                    completedPersonal={!!saved && saved.next > 0}
                    recoveryMode={recoveringContacts}
                  />
                ) : (
                  StepComponent && (
                    <StepComponent
                      {...(currentStep === 1
                        ? {
                            onExistingBaSaved: (ba: string) =>
                              navigateWithSavedData(2, undefined, ba),
                          }
                        : {})}
                      data={formData}
                      errors={errors}
                      onChange={handleChange}
                      onNext={handleNext}
                      onResume={handleResume}
                      onBack={handleBack}
                      onSubmit={handleSubmit}
                      isLoading={isLoading}
                      onBackToMobile={handleBackToEmailCheck}
                      onManualProgress={onManualProgress}
                      onRegistrationSessionRequired={
                        handleRegistrationSessionRequired
                      }
                      onVerifiedReview={() => navigateWithSavedData(5)}
                      manualNavigation={manualNavigation}
                    />
                  )
                )}
              </div>
            </div>
          </>
        )}

        {newRegistrationModal}
      </div>
    </RegistrationLayout>
  );
};

// Helper Components
const ErrorMessage = ({ message }: { message: string }) => (
  <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 sm:p-4 text-xs sm:text-sm font-medium text-red-700">
    <span className="flex-shrink-0 text-base sm:text-lg">❌</span>
    <span>{message}</span>
  </div>
);

const SuccessMessage = ({ message }: { message: string }) => (
  <div className="mb-4 flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-3 sm:p-4 text-xs sm:text-sm font-medium text-green-700">
    <span className="flex-shrink-0 text-base sm:text-lg">✅</span>
    <span>{message}</span>
  </div>
);

export default DistributorRegistrationFlow;
