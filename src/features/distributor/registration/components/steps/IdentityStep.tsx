"use client";

import React, { useState, useEffect, useRef } from "react";
import { Input } from "@/components/common/Input";
import "@/components/common/Button";
import { DatePicker } from "../DatePicker";
import { PasswordInput } from "../PasswordInput";
import { StepProps } from "../../types";
import authApi from "@/lib/redux/api/authApi";
import {
  useDistributorsendOTPMutation,
  useVerifyPhoneOTPMutation,
  useVerifyEmailOTPMutation,
  useStep1PersonalMutation,
  useLazyGetStepDataQuery,
  distributorAuthApi,
  saveRegistrationToken,
  clearRegistrationToken,
  getRegistrationToken,
} from "@/lib/redux/api/distributor/distributorauthApis";
import {
  CheckCircle,
  Phone,
  Mail,
  Loader2,
  PlusCircle,
  AlertTriangle,
  X,
  Lock,
  User,
  Calendar,
} from "lucide-react";
import { useAppDispatch } from "@/lib/redux/hooks";
import { showToast } from "@/lib/slices/toastSlice";
import { InfoBox } from "../InfoBox";
import { readCaughtMessage } from "@/lib/utils/readCaughtMessage";

import { readSavedRegistration } from "../../resume";

const normalizeEmail = (value: string) => value.trim().toLowerCase();
const isValidEmail = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
const normalizeMobile = (value: string) => {
  const digits = value.replace(/\D/g, "");
  if (/^0091\d{10}$/.test(digits)) return digits.slice(4);
  if (/^91\d{10}$/.test(digits)) return digits.slice(2);
  if (/^0\d{10}$/.test(digits)) return digits.slice(1);
  return digits;
};
const isValidMobile = (value: string) => /^[6-9]\d{9}$/.test(value);

function verificationMessage(
  error: unknown,
  field: string,
  fallback: string,
): string {
  const payload = error as {
    data?: { message?: unknown; errors?: Record<string, unknown> };
    message?: unknown;
    errors?: Record<string, unknown>;
  } | null;
  const body = payload?.data ?? payload;
  const fieldError = body?.errors?.[field];
  if (Array.isArray(fieldError) && typeof fieldError[0] === "string")
    return fieldError[0];
  if (typeof fieldError === "string") return fieldError;
  if (typeof body?.message === "string" && body.message.trim())
    return body.message;
  const first = Object.values(body?.errors ?? {})
    .flat()
    .find((value) => typeof value === "string");
  return typeof first === "string"
    ? first
    : readCaughtMessage(error, "data", "message") || fallback;
}

const theme = {
  font: "'Inter', 'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
  gold: "#F9C744",
  goldDark: "#E6B33D",
  goldDeep: "#C9922A",
  navy: "#06101E",
  navySoft: "#0B1B2E",
};

export const IdentityStep: React.FC<StepProps & { resumeHint?: number | null; verifiedDraft?: boolean; recoveryMode?: boolean; completedPersonal?: boolean }> = ({
  data,
  errors,
  onChange,
  onNext,
  onResume,
  onBackToMobile,
  verifiedDraft = false,
  recoveryMode = false,
  completedPersonal = false,
}) => {
  const dispatch = useAppDispatch();
  const [ageError, setAgeError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isDataLoadedFromAPI, setIsDataLoadedFromAPI] = useState(verifiedDraft);
  const [showChangeEmailModal, setShowChangeEmailModal] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState("");
  const [stepError, setStepError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isHydrating, setIsHydrating] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState(verifiedDraft ? normalizeEmail(data.email) : "");
  const [verifiedMobile, setVerifiedMobile] = useState(verifiedDraft ? normalizeMobile(data.mobile) : "");
  const requestLock = useRef(false);
  const [requestBusy, setRequestBusy] = useState(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const beginRequest = () => {
    if (requestLock.current) return false;
    requestLock.current = true;
    setRequestBusy(true);
    return true;
  };
  const endRequest = () => {
    requestLock.current = false;
    if (mountedRef.current) setRequestBusy(false);
  };

  const [passwordMatchError, setPasswordMatchError] = useState<string>("");

  // ✅ FIX: Navigation locks
  const [isNavigating, setIsNavigating] = useState(false);
  const hasNavigatedRef = useRef(false);

  // Mobile verification states
  const [mobileInput, setMobileInput] = useState(verifiedDraft ? normalizeMobile(data.mobile) : "");
  const [mobileOtpInput, setMobileOtpInput] = useState("");
  const [isMobileVerified, setIsMobileVerified] = useState(verifiedDraft);
  const [showMobileOtp, setShowMobileOtp] = useState(false);
  const [mobileError, setMobileError] = useState("");
  const [mobileResendTimer, setMobileResendTimer] = useState(0);
  const [isMobileOtpSending, setIsMobileOtpSending] = useState(false);
  const [isMobileVerifying, setIsMobileVerifying] = useState(false);

  // Email verification states
  const [emailInput, setEmailInput] = useState(normalizeEmail(data.email));
  const [emailOtpInput, setEmailOtpInput] = useState("");
  const [isEmailVerified, setIsEmailVerified] = useState(verifiedDraft);
  const [showEmailOtp, setShowEmailOtp] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [emailResendTimer, setEmailResendTimer] = useState(0);
  const [isEmailOtpSending, setIsEmailOtpSending] = useState(false);
  const [isEmailVerifying, setIsEmailVerifying] = useState(false);

  const [tempToken, setTempToken] = useState(() => verifiedDraft ? getRegistrationToken() : "");

  const [apiFields, setApiFields] = useState({
    full_name: verifiedDraft && !!data.full_name,
    date_of_birth: verifiedDraft && !!data.date_of_birth,
    email: verifiedDraft,
    mobile: verifiedDraft,
    password: verifiedDraft && completedPersonal,
  });

  // Verification is tied to the contact confirmed in this component session.
  const emailReady =
    isEmailVerified &&
    !!verifiedEmail &&
    verifiedEmail === normalizeEmail(emailInput);
  const mobileReady =
    emailReady &&
    isMobileVerified &&
    !!verifiedMobile &&
    verifiedMobile === mobileInput;
  const contactBusy = requestBusy || isHydrating;
  // Recovery is outside the numbered registration steps.
  const verificationOnly = recoveryMode;
  const mobileLocked =
    !emailReady || contactBusy || isSubmitting || isNavigating;

  // Handle password changes with real-time confirmation validation
  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    onChange(e);

    if (name === "confirm_password") {
      if (data.password && value !== data.password) {
        setPasswordMatchError("Passwords do not match");
      } else {
        setPasswordMatchError("");
      }
    }

    if (name === "password") {
      if (data.confirm_password && value !== data.confirm_password) {
        setPasswordMatchError("Passwords do not match");
      } else {
        setPasswordMatchError("");
      }
    }
  };

  const [sendOTP] = useDistributorsendOTPMutation();
  const [verifyPhoneOTP] = useVerifyPhoneOTPMutation();
  const [verifyEmailOTP] = useVerifyEmailOTPMutation();
  const [step1Personal] = useStep1PersonalMutation();
  const [getStepData, { isLoading: isLoadingStepData }] =
    useLazyGetStepDataQuery();

  const resetDistributorAPI = () => {
    try {
      dispatch(distributorAuthApi.util.resetApiState());
      dispatch(authApi.util.resetApiState());
    } catch (error) {
      console.error("Error resetting API:", error);
    }
  };

  const clearAllRegistrationData = (clearCache: boolean = true) => {
    setIsMobileVerified(false);
    setShowMobileOtp(false);
    setMobileInput("");
    setMobileOtpInput("");
    setMobileError("");
    setMobileResendTimer(0);
    setIsEmailVerified(false);
    setEmailInput("");
    setEmailOtpInput("");
    setEmailError("");
    setEmailResendTimer(0);
    setTempToken("");
    setIsDataLoadedFromAPI(false);
    setAgeError("");
    setIsSubmitting(false);
    setPasswordMatchError("");
    setApiFields({
      full_name: false,
      date_of_birth: false,
      email: false,
      mobile: false,
      password: false,
    });
    setVerifiedEmail("");
    setVerifiedMobile("");
    setShowEmailOtp(false);
    setStepError("");
    setSubmitError("");

    const itemsToClear = [
      "distributor_verified_phone",
      "distributor_phone_verified",
      "distributor_mobile",
      "distributor_verified_email",
      "distributor_email_verified",
      "distributor_temp_token",
      "distributor_exists",
      "distributor_status",
      "user_data",
      "customer_otp",
      "customer_phone",
      "distributor_step_data",
      "distributor_step_completed",
      "distributor_application",
      "distributor_application_data",
      "distributor_application_status",
      "verified_phone",
      "phone_verified",
      "verified_email",
      "email_verified",
      "temp_token",
      "distributor_check_status",
      "distributor_phone",
      "distributor_fresh_registration",
      "distributor_user_data",
      "registration_step",
      "registration_data",
      "registration_completed",
      "auth_token",
      "auth_user",
      "auth_verified",
      "otp_timer",
      "otp_attempts",
      "otp_resend_timer",
      "distributor_email",
    ];

    itemsToClear.forEach((key) => localStorage.removeItem(key));
    clearRegistrationToken();

    if (clearCache) resetDistributorAPI();
  };

  // ==========================================
  // FETCH STEP DATA FROM API
  // ==========================================
  const fetchStepData = async (confirmedEmail: string) => {
    setIsHydrating(true);
    setStepError("");
    try {
      const token = getRegistrationToken();
      const response = await getStepData({ step: "1", phone: confirmedEmail }, false).unwrap();
      if (!token || token !== getRegistrationToken()) throw new Error("Registration session changed. Verify again.");
      if (!mountedRef.current) return;
      if (!response.status || !response.step_data?.user) {
        setStepError(
          response.message ||
            "Could not load registration details. Please try verification again.",
        );
        return;
      }
      const userData = response.step_data
        .user as typeof response.step_data.user & {
        is_registered?: number | boolean | string;
      };
      if (
        !userData.email ||
        normalizeEmail(userData.email) !== confirmedEmail
      ) {
        setStepError(
          "Registration details do not match the verified email. Please contact support.",
        );
        return;
      }
      if (
        String(userData.is_registered) === "1" ||
        String(userData.is_registered) === "true"
      ) {
        setStepError(
          "An account already exists with these details. Please sign in or contact support.",
        );
        return;
      }
      if (!userData.phone || normalizeMobile(userData.phone) !== mobileInput) {
        setStepError("Registration details do not match the verified mobile. Please verify again.");
        return;
      }
      setApiFields({
        full_name: !!userData.full_name,
        date_of_birth: !!userData.date_of_birth,
        email: !!userData.email,
        mobile: !!userData.phone,
        password: false, // Never load a password or password hash into the form.
      });
      if (userData.full_name) {
        onChange({
          target: { name: "full_name", value: userData.full_name },
        } as any);
      }
      if (userData.date_of_birth) {
        const dob = userData.date_of_birth.split(/[T ]/)[0];
        onChange({ target: { name: "date_of_birth", value: dob } } as any);
        const age = validateAge(dob);
        setAgeError(
          age < 18 && age > 0
            ? "You must be at least 18 years old to register as a distributor"
            : "",
        );
      }
      const snapshot = readSavedRegistration(response);
      if (!snapshot) {
        setStepError("Saved registration details could not be validated. Please retry or contact support.");
        return;
      }
      if (snapshot.next === 0 && Number(snapshot.user.registration_step) > 0) {
        setStepError("Saved personal information is incomplete or inconsistent. Please contact support before continuing.");
        return;
      }
      setIsDataLoadedFromAPI(true);
      const resumeStep = snapshot.next;
      if ((resumeStep > 0 || recoveryMode) && onResume) {
        setIsNavigating(true);
        onResume(resumeStep);
      }
    } catch (error: unknown) {
      if (mountedRef.current)
        setStepError(
          verificationMessage(
            error,
            "email",
            "Failed to load registration details. Please try again.",
          ),
        );
    } finally {
      if (mountedRef.current) setIsHydrating(false);
    }
  };

  const validateAge = (dob: string) => {
    if (!dob) return 0;
    const birthDate = new Date(dob);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (
      monthDiff < 0 ||
      (monthDiff === 0 && today.getDate() < birthDate.getDate())
    ) {
      age--;
    }
    return age;
  };

  useEffect(() => {
    const incomingEmail = normalizeEmail(
      data.email || localStorage.getItem("distributor_email") || "",
    );
    if (incomingEmail && !emailInput) setEmailInput(incomingEmail);
    // Only the email address is carried over; stored flags are not verification proof.
    // A fresh email OTP creates/refreshes the registration token.
  }, [data.email]);

  useEffect(() => {
    if (emailReady && data.mobile && !mobileInput && !isDataLoadedFromAPI) {
      setMobileInput(normalizeMobile(data.mobile));
    }
  }, [emailReady, data.mobile, mobileInput, isDataLoadedFromAPI]);

  useEffect(() => {
    if (mobileResendTimer > 0) {
      const timer = setTimeout(
        () => setMobileResendTimer(mobileResendTimer - 1),
        1000,
      );
      return () => clearTimeout(timer);
    }
  }, [mobileResendTimer]);

  useEffect(() => {
    if (emailResendTimer > 0) {
      const timer = setTimeout(
        () => setEmailResendTimer(emailResendTimer - 1),
        1000,
      );
      return () => clearTimeout(timer);
    }
  }, [emailResendTimer]);

  const handleDobChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const dob = e.target.value;
    onChange(e);
    const age = validateAge(dob);
    if (age < 18 && age > 0) {
      setAgeError(
        "You must be at least 18 years old to register as a distributor",
      );
    } else {
      setAgeError("");
    }
  };

  const handleNewRegistration = () => {
    if (requestLock.current || isSubmitting || isNavigating) return;
    clearAllRegistrationData(true);
    setShowConfirmModal(false);
    dispatch(showToast({ message: "Starting new registration", type: "info" }));
    if (onBackToMobile) onBackToMobile();
  };

  const handleConfirmEmailChange = () => {
    if (!isValidEmail(newEmailInput)) {
      dispatch(
        showToast({
          message: "Please enter a valid email address",
          type: "error",
        }),
      );
      return;
    }
    if (requestLock.current) return;
    setIsEmailVerified(false);
    setVerifiedEmail("");
    setIsMobileVerified(false);
    setVerifiedMobile("");
    setMobileInput("");
    setMobileOtpInput("");
    setShowMobileOtp(false);
    setMobileError("");
    setMobileResendTimer(0);
    setTempToken("");
    setStepError("");
    setIsDataLoadedFromAPI(false);
    setApiFields({
      full_name: false,
      date_of_birth: false,
      email: false,
      mobile: false,
      password: false,
    });
    setShowEmailOtp(false);
    setEmailOtpInput("");
    setEmailError("");
    setEmailResendTimer(0);
    setEmailInput(normalizeEmail(newEmailInput));

    onChange({
      target: { name: "email", value: normalizeEmail(newEmailInput) },
    } as any);
    for (const name of [
      "mobile",
      "full_name",
      "date_of_birth",
      "password",
      "confirm_password",
    ]) {
      onChange({ target: { name, value: "" } } as any);
    }
    for (const key of [
      "distributor_verified_phone",
      "distributor_phone_verified",
      "distributor_temp_token",
      "distributor_user_data",
    ])
      localStorage.removeItem(key);
    localStorage.removeItem("distributor_verified_email");
    localStorage.removeItem("distributor_email_verified");
    localStorage.removeItem("distributor_email");
    clearRegistrationToken();

    resetDistributorAPI();
    setShowChangeEmailModal(false);
    setApiFields((prev) => ({ ...prev, email: false }));
    dispatch(
      showToast({
        message: `Email changed to ${newEmailInput}. Please verify again.`,
        type: "success",
      }),
    );
  };

  // ========== MOBILE OTP FUNCTIONS ==========
  const handleSendMobileOTP = async () => {
    if (!emailReady) {
      setMobileError("Please verify your email address first.");
      return;
    }
    if (!isValidMobile(mobileInput)) {
      setMobileError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }
    if (!tempToken) {
      setMobileError(
        "Email verification session expired. Please go back and verify your email again.",
      );
      return;
    }
    if (
      mobileReady ||
      isNavigating ||
      isSubmitting ||
      isHydrating ||
      stepError ||
      mobileResendTimer > 0 ||
      !beginRequest()
    )
      return;
    setIsMobileOtpSending(true);
    setMobileError("");
    setShowMobileOtp(false);
    setMobileOtpInput("");
    try {
      const response = await sendOTP({
        phone: "+91" + mobileInput,
        type: "phone",
        temp_token: tempToken,
      } as any).unwrap();
      if (!mountedRef.current) return;
      if (response.status) {
        if (!response.temp_token || response.temp_token !== tempToken) {
          clearRegistrationToken();
          setTempToken("");
          setIsEmailVerified(false);
          setVerifiedEmail("");
          setEmailResendTimer(0);
          setMobileError("Registration session changed. Verify your email again.");
          return;
        }
        setShowMobileOtp(true);
        setMobileResendTimer(60);
        if (response.temp_token) {
          setTempToken(response.temp_token);
          saveRegistrationToken(response.temp_token);
        }
        dispatch(
          showToast({
            message: response.message || "Mobile OTP sent successfully",
            type: "success",
          }),
        );
      } else
        setMobileError(
          verificationMessage(response, "phone", "Failed to send mobile OTP"),
        );
    } catch (error: unknown) {
      if (mountedRef.current)
        setMobileError(
          verificationMessage(error, "phone", "Failed to send mobile OTP"),
        );
    } finally {
      if (mountedRef.current) setIsMobileOtpSending(false);
      endRequest();
    }
  };

  const handleVerifyMobileOTP = async () => {
    if (!emailReady) {
      setMobileError("Please verify your email address first.");
      return;
    }
    if (!showMobileOtp || !/^\d{6}$/.test(mobileOtpInput)) {
      setMobileError("Please enter a valid 6-digit OTP.");
      return;
    }
    if (!tempToken || !isValidMobile(mobileInput)) {
      setMobileError("Please request a fresh mobile OTP.");
      return;
    }
    if (
      mobileReady ||
      isNavigating ||
      isSubmitting ||
      isHydrating ||
      stepError ||
      !beginRequest()
    )
      return;
    setIsMobileVerifying(true);
    setMobileError("");
    try {
      const response = await verifyPhoneOTP({
        phone: "+91" + mobileInput,
        otp: mobileOtpInput,
        temp_token: tempToken,
      } as any).unwrap();
      if (!mountedRef.current) return;
      if (response.status) {
        if (!response.temp_token || response.temp_token !== tempToken) {
          clearRegistrationToken();
          setTempToken("");
          setIsEmailVerified(false);
          setVerifiedEmail("");
          setEmailResendTimer(0);
          setMobileError("Registration session changed. Verify your email again.");
          return;
        }
        setVerifiedMobile(mobileInput);
        setIsMobileVerified(true);
        setShowMobileOtp(false);
        onChange({ target: { name: "mobile", value: mobileInput } } as any);
        onChange({ target: { name: "mobile_verified", value: true } } as any);
        localStorage.setItem("distributor_verified_phone", mobileInput);
        localStorage.setItem("distributor_phone_verified", "true");
        if (response.temp_token) {
          setTempToken(response.temp_token);
          saveRegistrationToken(response.temp_token);
        }
        sessionStorage.setItem("idk_resume_email", verifiedEmail);
        localStorage.setItem("distributor_email", verifiedEmail);
        await fetchStepData(verifiedEmail);
        if (!mountedRef.current) return;
        dispatch(
          showToast({
            message:
              "Mobile verified successfully. Loading saved registration.",
            type: "success",
          }),
        );
      } else
        setMobileError(verificationMessage(response, "otp", "Invalid OTP"));
    } catch (error: unknown) {
      if (mountedRef.current)
        setMobileError(
          verificationMessage(error, "otp", "Failed to verify mobile OTP"),
        );
    } finally {
      if (mountedRef.current) setIsMobileVerifying(false);
      endRequest();
    }
  };

  // ========== EMAIL OTP FUNCTIONS ==========
  const handleSendEmailOTP = async () => {
    const email = normalizeEmail(emailInput);
    if (!isValidEmail(email)) {
      setEmailError("Please enter a valid email address.");
      return;
    }
    if (
      emailReady ||
      isNavigating ||
      isSubmitting ||
      emailResendTimer > 0 ||
      !beginRequest()
    )
      return;
    setIsEmailOtpSending(true);
    setEmailError("");
    setStepError("");
    setShowEmailOtp(false);
    setEmailOtpInput("");
    setIsMobileVerified(false);
    setVerifiedMobile("");
    setShowMobileOtp(false);
    setMobileOtpInput("");
    setMobileError("");
    setMobileResendTimer(0);
    for (const key of [
      "distributor_verified_email",
      "distributor_email_verified",
      "distributor_verified_phone",
      "distributor_phone_verified",
      "distributor_temp_token",
    ])
      localStorage.removeItem(key);
    clearRegistrationToken();
    setTempToken("");
    try {
      // Start email verification independently; do not reuse an unrelated saved draft token.
      const response = await sendOTP({ email, type: "email" } as any).unwrap();
      if (!mountedRef.current) return;
      if (response.status) {
        if (!response.temp_token) {
          setEmailError("Registration session unavailable. Please request a new OTP.");
          return;
        }
        setShowEmailOtp(true);
        setEmailResendTimer(60);
        if (response.temp_token) {
          setTempToken(response.temp_token);
          saveRegistrationToken(response.temp_token);
        }
        dispatch(
          showToast({
            message: response.message || "Email OTP sent successfully",
            type: "success",
          }),
        );
      } else
        setEmailError(
          verificationMessage(response, "email", "Failed to send email OTP"),
        );
    } catch (error: unknown) {
      if (mountedRef.current)
        setEmailError(
          verificationMessage(error, "email", "Failed to send email OTP"),
        );
    } finally {
      if (mountedRef.current) setIsEmailOtpSending(false);
      endRequest();
    }
  };

  const handleVerifyEmailOTP = async () => {
    const email = normalizeEmail(emailInput);
    if (
      !showEmailOtp ||
      !/^\d{6}$/.test(emailOtpInput) ||
      !isValidEmail(email)
    ) {
      setEmailError("Please enter a valid 6-digit email OTP.");
      return;
    }
    if (emailReady || isNavigating || isSubmitting || !beginRequest()) return;
    setIsEmailVerifying(true);
    setEmailError("");
    try {
      const response = await verifyEmailOTP({
        email,
        otp: emailOtpInput,
        ...(tempToken ? { temp_token: tempToken } : {}),
      } as any).unwrap();
      if (!mountedRef.current) return;
      if (response.status) {
        const nextToken = response.temp_token;
        if (!nextToken) {
          setEmailError(
            "Email verification session could not be established. Please request a new OTP.",
          );
          setShowEmailOtp(false);
          setEmailResendTimer(0);
          return;
        }
        setTempToken(nextToken);
        saveRegistrationToken(nextToken);
        setVerifiedEmail(email);
        setIsEmailVerified(true);
        setShowEmailOtp(false);
        onChange({ target: { name: "email", value: email } } as any);
        onChange({ target: { name: "email_verified", value: true } } as any);
        localStorage.setItem("distributor_verified_email", email);
        localStorage.setItem("distributor_email_verified", "true");
        if (mountedRef.current)
          dispatch(
            showToast({
              message:
                "Email verified successfully. Continue with mobile verification.",
              type: "success",
            }),
          );
      } else setEmailError(verificationMessage(response, "otp", "Invalid OTP"));
    } catch (error: unknown) {
      if (mountedRef.current)
        setEmailError(
          verificationMessage(error, "otp", "Failed to verify email OTP"),
        );
    } finally {
      if (mountedRef.current) setIsEmailVerifying(false);
      endRequest();
    }
  };

  // ========== SUBMIT STEP 1 (WITH RACE CONDITION FIX) ==========
  const handleSubmit = async () => {
    if (hasNavigatedRef.current || isNavigating || isSubmitting || contactBusy)
      return;
    if (!emailReady) {
      setEmailError("Please verify your email address first.");
      return;
    }
    if (!mobileReady) {
      setMobileError("Please verify your mobile number first.");
      return;
    }
    if (stepError || ageError) return;
    if (!tempToken || getRegistrationToken() !== tempToken) {
      setSubmitError("Registration session expired or changed. Please verify both contacts again.");
      return;
    }
    setPasswordMatchError("");
    if (completedPersonal && verifiedDraft) {
      // Parent already fetched authenticated completed Step 1. Continue is a
      // navigation operation, not a new password or personal-information POST.
      setIsNavigating(true);
      onNext?.();
      return;
    }
    if (recoveryMode) return;

    // Standard Validation for a new/incomplete personal step
    if (!data.full_name)
      return dispatch(
        showToast({ message: "Full name is required", type: "error" }),
      );
    if (!data.date_of_birth)
      return dispatch(
        showToast({ message: "Date of birth is required", type: "error" }),
      );

    if (
      !data.password ||
      data.password.length < 8 ||
      data.password !== data.confirm_password
    ) {
      return dispatch(
        showToast({
          message: "Enter a valid password and matching confirmation.",
          type: "error",
        }),
      );
    }
    if (!beginRequest()) return;

    setIsSubmitting(true);
    setSubmitError("");

    try {
      const formattedMobile = "+91" + verifiedMobile;
      const requestData: any = {
        email: verifiedEmail,
        full_name: data.full_name,
        phone: formattedMobile,
        date_of_birth: data.date_of_birth,
        country: "India",
        terms_condition: "1",
        account_type: "distributor",
      };

      requestData.password = data.password;
      requestData.password_confirmation = data.confirm_password;

      const response = await step1Personal(requestData).unwrap();
      if (!mountedRef.current) return;

      if (response.status) {
        // Keep the verified registration token until final submission or explicit restart.
        localStorage.removeItem("distributor_step_data");
        localStorage.setItem("distributor_step_completed", "1");

        if (response.user) {
          localStorage.removeItem("distributor_user_data");
          if (response.user.email)
            localStorage.setItem("distributor_email", response.user.email);
          if (response.user.phone)
            localStorage.setItem("distributor_phone", response.user.phone);
        }

        // ✅ LOCK UI FIRST
        setIsNavigating(true);

        // Step 1 POST is authoritative; do not bypass it via historical GET flags.

        // ✅ Navigate only once, no setTimeout
        if (!hasNavigatedRef.current) {
          hasNavigatedRef.current = true;
          dispatch(
            showToast({
              message: response.message || "Personal information saved",
              type: "success",
            }),
          );
          onNext?.();
        }
      } else {
        setSubmitError(
          verificationMessage(response, "phone", "Failed to save data"),
        );
        dispatch(
          showToast({
            message: verificationMessage(
              response,
              "phone",
              "Failed to save data",
            ),
            type: "error",
          }),
        );
      }
    } catch (error: any) {
      let errorMessage = "Failed to save personal information";
      if (error?.data?.message) errorMessage = error.data.message;
      if (error?.data?.errors) {
        const validationErrors = Object.values(error.data.errors).flat();
        if (validationErrors.length > 0)
          errorMessage = validationErrors.join(", ");
      }
      if (mountedRef.current) {
        dispatch(showToast({ message: errorMessage, type: "error" }));
        setSubmitError(errorMessage);
      }
    } finally {
      if (mountedRef.current) setIsSubmitting(false);
      endRequest();
      // Don't reset isNavigating so button stays locked
    }
  };

  const isFieldDisabled = (fieldName: string) => {
    if (isDataLoadedFromAPI && apiFields[fieldName as keyof typeof apiFields]) {
      return true;
    }
    return false;
  };

  // Continue requires current-session verification of both contacts.
  const isContinueEnabled = () =>
    !isSubmitting &&
    !isNavigating &&
    !contactBusy &&
    !stepError &&
    !ageError &&
    emailReady &&
    mobileReady &&
    !!data.full_name &&
    !!data.date_of_birth &&
    ((completedPersonal && verifiedDraft) ||
      (!!data.password && data.password.length >= 8 &&
       data.password === data.confirm_password && !passwordMatchError));

  const pendingMessage = !emailReady
    ? "Verify your email address to unlock mobile verification."
    : contactBusy && !mobileReady
      ? "Please wait while verification is in progress."
      : !mobileReady
        ? "Email verified. Enter and verify your mobile number to continue."
        : verificationOnly
          ? "Both contacts verified. Loading your saved registration…"
          : completedPersonal
            ? "Saved personal information loaded. Continue without re-entering your password."
            : "Both contact details verified. Complete your personal information to continue.";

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
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 sm:gap-3 mb-1">
                    <div className="w-9 sm:w-11 h-9 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[var(--gold)] via-[var(--gold-dark)] to-[var(--gold-deep)] flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(249,199,68,0.55)] flex-shrink-0">
                      <User className="w-4 sm:w-5 h-4 sm:h-5 text-[var(--navy)]" />
                    </div>
                    <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-[var(--navy)]">
                      {verificationOnly ? "Session verification" : "Personal Information"}
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-gray-500 font-medium">
                    {verificationOnly ? "Verify your contacts to resume your saved application." : completedPersonal ? "Your saved details are verified." : "Verify your contact details to continue"}
                  </p>
                  {isLoadingStepData && (
                    <div className="flex items-center justify-start gap-2 mt-2 text-xs sm:text-sm text-gray-500">
                      <Loader2 className="w-3 sm:w-4 h-3 sm:h-4 animate-spin" />
                      Loading your registration details...
                    </div>
                  )}
                  {isDataLoadedFromAPI && (
                    <div className="mt-2 text-[10px] sm:text-xs font-semibold text-blue-600 bg-blue-50 py-1 px-2 sm:px-3 rounded-full inline-block">
                      Existing data loaded
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  disabled={isNavigating || contactBusy || isSubmitting}
                  className="group flex-shrink-0 flex items-center justify-center gap-1 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full border border-[var(--gold)]/40 bg-[#FFFBEF] text-xs sm:text-sm font-semibold text-[var(--gold-deep)] hover:bg-[var(--gold)] hover:text-[var(--navy)] hover:border-[var(--gold)] shadow-sm hover:shadow-md transition-all duration-200 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <PlusCircle className="w-3 sm:w-4 h-3 sm:h-4" />
                  <span>Change email / start over</span>
                </button>
              </div>

              <InfoBox type="info" title={verificationOnly ? "Your saved progress is safe" : "Why we need this information"}>
                {verificationOnly ? "Your completed steps remain saved. This is a separate session check, not a registration step." : "Your personal details help us verify your identity and ensure compliance with regulatory requirements."}
              </InfoBox>

              {data.email && (
                <div className="bg-blue-50/80 backdrop-blur-sm p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-blue-200 text-xs sm:text-sm text-blue-700 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <Mail className="w-3.5 sm:w-4 h-3.5 sm:h-4 flex-shrink-0" />
                    <span className="font-medium truncate">
                      {data.email}
                      {!emailReady && (
                        <span className="ml-1 sm:ml-2 text-amber-600 font-normal">
                          (Verify below)
                        </span>
                      )}
                      {emailReady && (
                        <span className="ml-1 sm:ml-2 text-green-600 font-normal flex items-center gap-0.5 sm:gap-1">
                          <CheckCircle className="w-3 sm:w-3.5 h-3 sm:h-3.5" />
                          <span className="hidden xs:inline">Verified</span>
                          <span className="xs:hidden">✓</span>
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              )}

              {/* Email Verification Section */}
              <div className="border border-gray-200 rounded-xl sm:rounded-2xl p-3 sm:p-5 bg-white/50">
                <div className="flex items-center gap-2 mb-2 sm:mb-3">
                  <Mail className="w-4 sm:w-5 h-4 sm:h-5 text-gray-600" />
                  <h3 className="text-sm sm:text-base font-semibold text-gray-800">
                    Email Verification
                  </h3>
                  {emailReady && (
                    <span className="ml-auto flex items-center gap-0.5 sm:gap-1 text-xs sm:text-sm text-green-600 font-medium">
                      <CheckCircle className="w-3 sm:w-4 h-3 sm:h-4" />
                      <span className="hidden xs:inline">Verified</span>
                      <span className="xs:hidden">✓</span>
                    </span>
                  )}
                </div>

                {emailReady ? (
                  <div className="flex items-center justify-between bg-green-50 rounded-xl p-3 border border-green-200">
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                      <div className="w-6 sm:w-8 h-6 sm:h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
                        <CheckCircle className="w-4 sm:w-5 h-4 sm:h-5 text-green-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] sm:text-xs text-gray-500">
                          Verified Email
                        </p>
                        <p className="text-sm sm:text-base font-medium text-gray-800 truncate">
                          {emailInput}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="relative">
                      <Input
                        label="Email Address"
                        type="email"
                        value={emailInput}
                        onChange={() => {}}
                        error=""
                        placeholder="Enter your email address"
                        helperText={
                          data.email
                            ? `Email from previous step: ${data.email}. Verify with OTP.`
                            : "We'll send OTP to verify your email"
                        }
                        className="w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl border-gray-200 bg-gray-50 cursor-not-allowed text-sm sm:text-base"
                        disabled={true}
                      />

                      {!showEmailOtp && (
                        <button
                          type="button"
                          onClick={handleSendEmailOTP}
                          disabled={
                            contactBusy ||
                            !isValidEmail(emailInput) ||
                            emailResendTimer > 0 ||
                            isNavigating ||
                            isSubmitting
                          }
                          className="mt-2 w-full sm:w-auto sm:absolute sm:right-3 sm:top-14 sm:-translate-y-1/2 sm:mt-0 bg-[var(--gold)] hover:bg-[var(--gold-dark)] text-[var(--navy)] font-semibold px-4 py-2 rounded-lg text-xs sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {isEmailOtpSending ? (
                            <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                          ) : (
                            "Send OTP"
                          )}
                        </button>
                      )}
                    </div>

                    {showEmailOtp && (
                      <div className="space-y-2 sm:space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                        <div className="relative">
                          <Input
                            label="Enter OTP"
                            type="text"
                            value={emailOtpInput}
                            onChange={(e) => {
                              const value = e.target.value.replace(/\D/g, "");
                              if (value.length <= 6) {
                                setEmailOtpInput(value);
                                setEmailError("");
                              }
                            }}
                            error=""
                            placeholder="Enter 6-digit OTP"
                            className="w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 text-sm sm:text-base sm:pr-[100px]"
                            disabled={
                              isEmailVerifying ||
                              isNavigating ||
                              contactBusy ||
                              isSubmitting
                            }
                          />

                          <button
                            type="button"
                            onClick={handleVerifyEmailOTP}
                            disabled={
                              contactBusy ||
                              !/^\d{6}$/.test(emailOtpInput) ||
                              isNavigating ||
                              isSubmitting
                            }
                            className="mt-2 w-full sm:w-auto sm:mt-0 sm:absolute sm:right-3 sm:top-14 sm:-translate-y-1/2 bg-[var(--gold)] hover:bg-[var(--gold-dark)] text-[var(--navy)] font-semibold px-4 py-2 rounded-lg text-xs sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap sm:min-w-[70px]"
                          >
                            {isEmailVerifying ? (
                              <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                            ) : (
                              "Verify"
                            )}
                          </button>
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleSendEmailOTP}
                            disabled={
                              emailResendTimer > 0 ||
                              contactBusy ||
                              isNavigating ||
                              isSubmitting
                            }
                            className="text-[10px] sm:text-sm text-[var(--gold-deep)] hover:text-[var(--gold-dark)] disabled:text-gray-400 disabled:cursor-not-allowed font-medium"
                          >
                            {emailResendTimer > 0
                              ? `Resend in ${emailResendTimer}s`
                              : "Resend OTP"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {emailError && (
                  <p
                    role="alert"
                    className="mt-3 text-xs sm:text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-3"
                  >
                    {emailError}
                  </p>
                )}
                {!emailReady && !emailError && (
                  <p role="status" className="mt-3 text-xs text-gray-600">
                    {showEmailOtp
                      ? "Enter the OTP sent to your email address."
                      : "Verify your email before proceeding to mobile verification."}
                  </p>
                )}
              </div>

              {/* Mobile Verification Section */}
              <div className="border border-gray-200 rounded-xl sm:rounded-2xl p-3 sm:p-5 bg-white/50">
                <div className="flex items-center gap-2 mb-2 sm:mb-3">
                  <Phone className="w-4 sm:w-5 h-4 sm:h-5 text-gray-600" />
                  <h3 className="text-sm sm:text-base font-semibold text-gray-800">
                    Mobile Verification
                  </h3>
                  {mobileReady && (
                    <span className="ml-auto flex items-center gap-0.5 sm:gap-1 text-xs sm:text-sm text-green-600 font-medium">
                      <CheckCircle className="w-3 sm:w-4 h-3 sm:h-4" />
                      <span className="hidden xs:inline">Verified</span>
                      <span className="xs:hidden">✓</span>
                    </span>
                  )}
                </div>

                {!emailReady && (
                  <div
                    role="status"
                    className="mb-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs sm:text-sm text-amber-800"
                  >
                    <Lock className="w-4 h-4 shrink-0" /> Verify your email
                    address first to unlock mobile verification.
                  </div>
                )}
                {mobileReady ? (
                  <div className="flex items-center justify-between bg-green-50 rounded-xl p-3 border border-green-200">
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                      <div className="w-6 sm:w-8 h-6 sm:h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
                        <CheckCircle className="w-4 sm:w-5 h-4 sm:h-5 text-green-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] sm:text-xs text-gray-500">
                          Verified Mobile
                        </p>
                        <p className="text-sm sm:text-base font-medium text-gray-800 truncate">
                          +91 {mobileInput}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="relative">
                      <Input
                        label="Mobile Number"
                        type="tel"
                        maxLength={10}
                        value={mobileInput}
                        onChange={(e) => {
                          if (mobileLocked || stepError || showMobileOtp)
                            return;
                          setMobileInput(
                            e.target.value.replace(/\D/g, "").slice(0, 10),
                          );
                          setMobileError("");
                          setVerifiedMobile("");
                          setIsMobileVerified(false);
                        }}
                        error=""
                        placeholder="Enter 10-digit mobile number"
                        helperText={
                          !emailReady
                            ? "Verify your email address first."
                            : "We'll send OTP to verify your number"
                        }
                        className="w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 text-sm sm:text-base sm:pr-[110px]"
                        disabled={mobileLocked || !!stepError || showMobileOtp}
                      />

                      {!showMobileOtp && (
                        <button
                          type="button"
                          onClick={handleSendMobileOTP}
                          disabled={
                            mobileLocked ||
                            !!stepError ||
                            !isValidMobile(mobileInput) ||
                            mobileResendTimer > 0
                          }
                          className="mt-2 w-full sm:w-auto sm:mt-0 sm:absolute sm:right-3 sm:top-1/2 sm:-translate-y-1/2 bg-[var(--gold)] hover:bg-[var(--gold-dark)] text-[var(--navy)] font-semibold px-4 py-2 rounded-lg text-xs sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          {isMobileOtpSending ? (
                            <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                          ) : (
                            "Send OTP"
                          )}
                        </button>
                      )}
                    </div>

                    {emailReady && showMobileOtp && (
                      <div className="space-y-2 sm:space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                        <div className="relative">
                          <Input
                            label="Enter OTP"
                            type="text"
                            value={mobileOtpInput}
                            onChange={(e) => {
                              const value = e.target.value.replace(/\D/g, "");
                              if (value.length <= 6) {
                                setMobileOtpInput(value);
                                setMobileError("");
                              }
                            }}
                            error=""
                            placeholder="Enter 6-digit OTP"
                            className="w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 text-sm sm:text-base sm:pr-[90px]"
                            disabled={mobileLocked || !!stepError}
                          />

                          <button
                            type="button"
                            onClick={handleVerifyMobileOTP}
                            disabled={
                              mobileLocked ||
                              !!stepError ||
                              !/^\d{6}$/.test(mobileOtpInput)
                            }
                            className="mt-2 w-full sm:w-auto sm:mt-0 sm:absolute sm:right-3 sm:top-14 sm:-translate-y-1/2 bg-[var(--gold)] hover:bg-[var(--gold-dark)] text-[var(--navy)] font-semibold px-4 py-2 rounded-lg text-xs sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap sm:min-w-[70px]"
                          >
                            {isMobileVerifying ? (
                              <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                            ) : (
                              "Verify"
                            )}
                          </button>
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleSendMobileOTP}
                            disabled={
                              mobileResendTimer > 0 ||
                              mobileLocked ||
                              !!stepError
                            }
                            className="text-[10px] sm:text-sm text-[var(--gold-deep)] hover:text-[var(--gold-dark)] disabled:text-gray-400 disabled:cursor-not-allowed font-medium"
                          >
                            {mobileResendTimer > 0
                              ? `Resend in ${mobileResendTimer}s`
                              : "Resend OTP"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {mobileError && (
                  <p
                    role="alert"
                    className="mt-3 text-xs sm:text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-3"
                  >
                    {mobileError}
                  </p>
                )}
                {emailReady && !mobileReady && !mobileError && (
                  <p role="status" className="mt-3 text-xs text-gray-600">
                    {showMobileOtp
                      ? "Enter the OTP sent to your mobile number."
                      : "Enter your mobile number and verify it with OTP."}
                  </p>
                )}
              </div>

              {/* Other Form Fields */}
              <div className="space-y-3 sm:space-y-4">
                {!verificationOnly && <>
                <Input
                  label="Full Name (as per PAN)"
                  name="full_name"
                  value={data.full_name || ""}
                  onChange={onChange}
                  error={errors.full_name}
                  placeholder={
                    isFieldDisabled("full_name")
                      ? "Name from existing account"
                      : "Enter your full name"
                  }
                  required
                  helperText={
                    isFieldDisabled("full_name")
                      ? "Full name from existing account"
                      : "Must match your PAN card name"
                  }
                  className="w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 text-sm sm:text-base"
                  disabled={
                    isFieldDisabled("full_name") ||
                    isNavigating ||
                    isSubmitting ||
                    contactBusy
                  }
                />

                <div className="space-y-1">
                  {isDataLoadedFromAPI && apiFields.date_of_birth ? (
                    <>
                      <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                        Date of Birth (From existing account - Read Only)
                      </label>
                      <div className="relative">
                        <div className="w-full h-12 sm:h-14 px-3 sm:px-4 py-2 sm:py-3 bg-gray-100 rounded-xl border border-gray-200 flex items-center text-gray-700">
                          <span className="flex-1 text-sm sm:text-base font-medium truncate">
                            {data.date_of_birth
                              ? new Date(data.date_of_birth).toLocaleDateString(
                                  "en-IN",
                                  {
                                    day: "2-digit",
                                    month: "2-digit",
                                    year: "numeric",
                                  },
                                )
                              : "Not provided"}
                          </span>
                          <Calendar className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-gray-400 ml-2 flex-shrink-0" />
                        </div>
                      </div>
                      <p className="text-[10px] sm:text-xs text-green-600 flex items-center gap-1 mt-1">
                        <Lock className="w-2.5 sm:w-3 h-2.5 sm:h-3" />
                        🔒 Date of birth is locked from your existing account
                      </p>
                    </>
                  ) : (
                    <DatePicker
                      label="Date of Birth"
                      value={data.date_of_birth || ""}
                      onChange={handleDobChange}
                      error={errors.date_of_birth || ageError}
                      helperText={
                        isFieldDisabled("date_of_birth")
                          ? "Date of birth from existing account"
                          : "You must be at least 18 years old"
                      }
                      required
                      disabled={
                        isFieldDisabled("date_of_birth") ||
                        isNavigating ||
                        isSubmitting ||
                        contactBusy
                      }
                    />
                  )}
                </div>

                <div className="space-y-1">
                  {isDataLoadedFromAPI && apiFields.password ? (
                    <>
                      <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                        Password (saved step)
                      </label>
                      <div className="relative">
                        <div className="w-full h-12 sm:h-14 px-3 sm:px-4 py-2 sm:py-3 bg-gray-100 rounded-xl border border-gray-200 flex items-center text-gray-700">
                          <span className="flex-1 font-mono text-xs sm:text-sm tracking-wider truncate">
                            Not displayed — no re-entry needed
                          </span>
                          <Lock className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-gray-400 ml-2 flex-shrink-0" />
                        </div>
                      </div>
                      <p className="text-[10px] sm:text-xs text-green-600 flex items-center gap-1 mt-1">
                        <Lock className="w-2.5 sm:w-3 h-2.5 sm:h-3" /> 🔒
                        Password is not displayed for security
                      </p>
                    </>
                  ) : (
                    <PasswordInput
                      label="Create Password"
                      name="password"
                      value={data.password || ""}
                      onChange={handlePasswordChange}
                      error={errors.password}
                      placeholder="Create a strong password"
                      helperText="Minimum 8 characters with uppercase, lowercase and number"
                      className="w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 outline-none text-sm sm:text-base"
                      required
                      disabled={isNavigating || contactBusy || isSubmitting}
                    />
                  )}
                </div>

                <div className="space-y-1">
                  {isDataLoadedFromAPI && apiFields.password ? (
                    <>
                      <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                        Confirm Password (saved step)
                      </label>
                      <div className="relative">
                        <div className="w-full h-12 sm:h-14 px-3 sm:px-4 py-2 sm:py-3 bg-gray-100 rounded-xl border border-gray-200 flex items-center text-gray-700">
                          <span className="flex-1 font-mono text-xs sm:text-sm tracking-wider truncate">
                            Not displayed — no re-entry needed
                          </span>
                          <Lock className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-gray-400 ml-2 flex-shrink-0" />
                        </div>
                      </div>
                    </>
                  ) : (
                    <PasswordInput
                      label="Confirm Password"
                      name="confirm_password"
                      value={data.confirm_password || ""}
                      onChange={handlePasswordChange}
                      error={errors.confirm_password || passwordMatchError}
                      placeholder="Confirm your password"
                      required
                      className="w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 outline-none text-sm sm:text-base"
                      disabled={isNavigating || contactBusy || isSubmitting}
                    />
                  )}
                </div>

                </>}
                {stepError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    {stepError}{" "}
                    <button
                      type="button"
                      disabled={contactBusy || isNavigating}
                      onClick={async () => {
                        if (!mobileReady || !beginRequest()) return;
                        try {
                          await fetchStepData(verifiedEmail);
                        } finally {
                          endRequest();
                        }
                      }}
                      className="ml-1 underline font-semibold"
                    >
                      Retry
                    </button>{" "}
                    <button
                      type="button"
                      disabled={contactBusy || isNavigating}
                      onClick={onBackToMobile}
                      className="ml-1 underline font-semibold"
                    >
                      Back to Email
                    </button>
                  </div>
                )}
                {submitError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    {submitError}
                  </p>
                )}
                {!stepError && (
                  <p
                    role="status"
                    aria-live="polite"
                    className={`text-xs sm:text-sm ${emailReady && mobileReady ? "text-green-700" : "text-amber-700"}`}
                  >
                    {pendingMessage}
                  </p>
                )}
                <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 sm:gap-4 pt-3 sm:pt-4">
                  <button
                    type="button"
                    onClick={onBackToMobile}
                    disabled={isNavigating || contactBusy || isSubmitting}
                    className="w-full sm:w-auto text-center text-gray-600 hover:text-gray-800 font-medium text-xs sm:text-sm transition-colors duration-200 py-2 sm:py-0 disabled:opacity-50"
                  >
                    Back to Email
                  </button>
                  {!verificationOnly && <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={!isContinueEnabled()}
                    className="w-full sm:w-auto bg-[var(--gold)] hover:bg-[var(--gold-dark)] text-[var(--navy)] font-semibold px-6 sm:px-8 py-2.5 sm:py-3 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all duration-200 shadow-[0_8px_20px_-6px_rgba(249,199,68,0.5)] hover:shadow-[0_12px_28px_-8px_rgba(249,199,68,0.6)] text-sm sm:text-base"
                  >
                    {isSubmitting || isNavigating ? (
                      <>
                        <Loader2 className="w-4 sm:w-5 h-4 sm:h-5 animate-spin" />
                        {isNavigating
                          ? "Loading next step..."
                          : isDataLoadedFromAPI
                            ? "Updating..."
                            : "Saving..."}
                      </>
                    ) : (
                      "Continue →"
                    )}
                  </button>}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Change Email Modal */}
      {showChangeEmailModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--navy)]/70 backdrop-blur-sm px-3 sm:px-4"
          style={{ fontFamily: theme.font }}
        >
          <div className="bg-white rounded-[24px] sm:rounded-[28px] max-w-md w-full mx-2 sm:mx-4 p-5 sm:p-7 shadow-[0_30px_80px_-20px_rgba(6,16,30,0.5)] relative">
            <button
              type="button"
              onClick={() => setShowChangeEmailModal(false)}
              className="absolute right-3 sm:right-4 top-3 sm:top-4 text-gray-400 hover:text-[#06101E] hover:bg-gray-100 rounded-full p-1 transition-colors"
            >
              <X className="w-4 sm:w-5 h-4 sm:h-5" />
            </button>
            <div className="flex justify-center mb-3 sm:mb-4">
              <div className="w-12 sm:w-16 h-12 sm:h-16 rounded-full bg-blue-100 flex items-center justify-center ring-4 ring-blue-50">
                <Mail className="w-6 sm:w-8 h-6 sm:h-8 text-blue-600" />
              </div>
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-center text-[#06101E] mb-1 sm:mb-2 tracking-tight">
              Change Email Address
            </h3>
            <p className="text-xs sm:text-sm text-gray-500 text-center mb-4 sm:mb-6 font-medium">
              Enter your new email address. You&apos;ll need to verify it again
              with OTP.
            </p>
            <div className="space-y-3 sm:space-y-4">
              <Input
                label="New Email Address"
                type="email"
                value={newEmailInput}
                onChange={(e) => setNewEmailInput(e.target.value)}
                placeholder="Enter new email address"
                className="w-full h-12 sm:h-14 px-3 sm:px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200 text-sm sm:text-base"
              />
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 sm:p-3">
                <p className="text-[10px] sm:text-xs text-amber-700 font-medium">
                  ⚠️ Changing email will reset your verification status and API
                  state. You&apos;ll need to verify the new email.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowChangeEmailModal(false)}
                  className="w-full sm:flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-2 sm:py-2.5 rounded-xl transition-colors duration-200 text-sm sm:text-base order-2 sm:order-1"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmEmailChange}
                  disabled={
                    contactBusy || isSubmitting || !isValidEmail(newEmailInput)
                  }
                  className="w-full sm:flex-1 bg-[var(--gold)] hover:bg-[var(--gold-dark)] text-[var(--navy)] font-semibold py-2 sm:py-2.5 rounded-xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_8px_20px_-6px_rgba(249,199,68,0.4)] text-sm sm:text-base order-1 sm:order-2"
                >
                  Change Email
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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
                disabled={contactBusy || isSubmitting || isNavigating}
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
