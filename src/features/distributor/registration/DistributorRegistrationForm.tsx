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
      return snapshot;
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
  ) => {
    if (leavingRegistration.current) return;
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

  const registrationNavigation = (
    <div className="mx-auto mb-4 w-full max-w-2xl px-1">
      {navigationError && (
        <p
          role="alert"
          className="mt-2 rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {navigationError}
        </p>
      )}
    </div>
  );

  // Shared confirmation modal for both registration and recovery screens.
  const newRegistrationModal = showNewRegistrationModal && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl max-w-md w-full mx-4 p-6 shadow-2xl relative animate-in slide-in-from-bottom-4 duration-300">
        <button
          type="button"
          onClick={() => setShowNewRegistrationModal(false)}
          className="absolute right-4 top-4 text-gray-400 hover:text-gray-600 transition-colors rounded-full hover:bg-gray-100 p-1"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex justify-center mb-4">
          <div className="w-20 h-20 rounded-full bg-red-50 flex items-center justify-center border-4 border-red-100">
            <AlertTriangle className="w-10 h-10 text-red-500" />
          </div>
        </div>

        <h3 className="text-2xl font-bold text-center text-[#06101E] mb-2">
          Start New Registration?
        </h3>

        <p className="text-gray-500 text-center text-sm mb-6 leading-relaxed">
          This clears local and session storage for this site, including the
          registration session. Saved server records are not deleted.
        </p>

        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6">
          <div className="flex items-start gap-3">
            <Trash2 className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-red-700">
                This action cannot be undone
              </p>
              <p className="text-xs text-red-600 mt-1">
                Unsaved entries will be cleared from this browser. Saved
                application details remain on the server.
              </p>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <Button
            type="button"
            onClick={() => setShowNewRegistrationModal(false)}
            className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium py-3 rounded-xl transition-all duration-200"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleNewRegistration}
            disabled={isResetting}
            className="flex-1 bg-red-500 hover:bg-red-600 text-white font-medium py-3 rounded-xl transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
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
        <div className="rounded-xl bg-white p-6 text-center text-[#06101E]">
          {restoring ? (
            <p role="status" className="text-[#06101E] font-medium">
              Loading your saved registration…
            </p>
          ) : (
            <>
              <p role="alert" className="text-[#06101E] font-medium">
                {restoreError}
              </p>
              <button
                type="button"
                className="mt-3 underline text-[#06101E] font-semibold"
                onClick={() => setRestoreAttempt((n) => n + 1)}
              >
                Retry
              </button>
              <button
                type="button"
                className="ml-4 underline text-[#06101E] font-semibold"
                onClick={handleBackToEmailCheck}
              >
                Change email
              </button>
            </>
          )}
        </div>
        {newRegistrationModal}
      </RegistrationLayout>
    );

  return (
    <RegistrationLayout showHeader={showEmailCheck}>
      {registrationNavigation}
      {showEmailCheck ? (
        <div className="min-h-screen flex  items-center justify-center bg-white rounded-2xl shadow-xl border border-gray-100">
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
        <div ref={progressTopRef} className="mx-auto w-full max-w-2xl">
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
                className="mt-2 text-center text-xs text-gray-600"
                role="status"
              >
                Saved progress: Step {resumeHint + 1} —{" "}
                {steps[resumeHint]?.title}
              </p>
            </>
          )}
          <section className="mt-5 rounded-2xl border border-gray-200 bg-white p-5 sm:p-7">
            <h2 className="text-xl font-bold text-[#06101E]">
              Continue your registration
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Use the password you created in Personal Information. You do not
              need to enter your saved application details again.
            </p>
            <form onSubmit={handlePasswordResume} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="resume-email"
                  className="block text-sm font-medium text-gray-700"
                >
                  Email address
                </label>
                <input
                  id="resume-email"
                  value={email}
                  readOnly
                  autoComplete="username"
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900"
                />
              </div>
              <div>
                <label
                  htmlFor="resume-password"
                  className="block text-sm font-medium text-gray-700"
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
                  className="mt-1 w-full rounded-xl border border-gray-300 px-4 py-3 text-gray-900"
                />
              </div>
              {passwordError && (
                <p
                  role="alert"
                  className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
                >
                  {passwordError}
                </p>
              )}
              <button
                type="submit"
                disabled={resumeBusy || !resumePassword}
                className="w-full rounded-xl bg-[#F9C744] px-5 py-3 text-sm font-semibold text-[#06101E] disabled:opacity-50"
              >
                {resumeBusy
                  ? "Signing in…"
                  : `Continue${recoveryStep !== null ? ` to ${steps[recoveryStep]?.title}` : " registration"}`}
              </button>
            </form>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={resumeBusy}
                onClick={openPersonalVerification}
                className="text-sm text-gray-700 underline"
              >
                Recover using email and mobile
              </button>
              <button
                type="button"
                disabled={resumeBusy}
                onClick={handleBackToEmailCheck}
                className="text-sm text-gray-700 underline"
              >
                Change email
              </button>
            </div>
          </section>
        </div>
      ) : (
        <>
          <div ref={progressTopRef} className="mb-4 scroll-mt-2">
            <ProgressSteps
              steps={steps}
              currentStep={displayStep}
              completedThrough={activeManual?.submitted ? 5 : unlockedStep - 1}
              unlockedStep={unlockedStep}
              onStepClick={handleStepClick}
            />
            {saved && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                {currentStep > 0 && (
                  <button
                    type="button"
                    onClick={handleBack}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-2 font-medium text-gray-700"
                  >
                    ← Previous step
                  </button>
                )}
                {reviewingPrevious && (
                  <button
                    type="button"
                    onClick={() => navigateWithSavedData(saved.next)}
                    className="ml-auto rounded-lg bg-[#F9C744] px-3 py-2 font-semibold text-[#06101E]"
                  >
                    Return to Step {saved.next + 1}: {steps[saved.next]?.title}{" "}
                    →
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6 gap-3">
              <span className="text-xs text-gray-400 font-medium">
                Step {displayStep + 1} of {totalSteps}
                {reviewingPrevious ? " · Viewing saved step" : ""}
              </span>
              <div className="flex items-center gap-2">
                <div className="w-20 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#F9C744] to-[#E6B33D] rounded-full transition-all duration-500"
                    style={{
                      width: `${progressPercent}%`,
                    }}
                  />
                </div>
                <span className="text-xs text-[#F9C744] font-medium">
                  {progressPercent}%
                </span>
              </div>
            </div>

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
        </>
      )}

      {newRegistrationModal}
    </RegistrationLayout>
  );
};

// Helper Components
const ErrorMessage = ({ message }: { message: string }) => (
  <div className="mb-4 text-sm text-red-600 bg-red-50 p-4 rounded-xl border border-red-100 flex items-start gap-2">
    <span className="text-lg flex-shrink-0">❌</span>
    <span>{message}</span>
  </div>
);

const SuccessMessage = ({ message }: { message: string }) => (
  <div className="mb-4 text-sm text-green-600 bg-green-50 p-4 rounded-xl border border-green-100 flex items-start gap-2">
    <span className="text-lg flex-shrink-0">✅</span>
    <span>{message}</span>
  </div>
);

export default DistributorRegistrationFlow;
