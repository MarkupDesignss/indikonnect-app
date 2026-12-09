// components/distributor/Login/ForgotPasswordModal.tsx

"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Mail,
  Key,
  Lock,
  Eye,
  EyeOff,
  CheckCircle,
  ArrowLeft,
} from "lucide-react";
import { Input } from "@/components/common/Input";
import {
  useForgotPasswordMutation,
  useVerifyResetOTPMutation,
  useResetPasswordMutation,
} from "@/lib/redux/api/distributor/distributorauthApis";
const OTP_SENT_MESSAGE =
  "If your account is eligible, a verification code will be sent to your registered email.";

function recoveryCode(err: unknown): string | undefined {
  const value = err as { data?: { code?: unknown } } | null;
  return typeof value?.data?.code === "string" ? value.data.code : undefined;
}

function recoveryError(err: unknown, fallback: string): string {
  const value = err as {
    status?: number | string;
    originalStatus?: number;
  } | null;
  const status =
    value?.status === "PARSING_ERROR" ? value.originalStatus : value?.status;
  const code = recoveryCode(err);
  if (status === 429) return "Too many attempts. Please try again later.";
  if (
    code === "ACCOUNT_RECOVERY_REQUIRED" ||
    code === "IDENTITY_REVIEW_REQUIRED" ||
    status === 409
  ) {
    return "Unable to recover this account online. Please contact support to verify ownership.";
  }
  if (code === "RESET_PROOF_REQUIRED")
    return "Verification expired. Please request a new OTP.";
  if (code === "INVALID_OTP")
    return "Invalid or expired OTP. Please try again.";
  return fallback;
}

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialEmail?: string;
  initialBaId?: string;
  onSuccess?: (email?: string) => void;
}

type Step = "email" | "otp" | "reset";

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialEmail = "",
  initialBaId = "",
}) => {
  // Step management
  const [currentStep, setCurrentStep] = useState<Step>("email");

  // Form data
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  // Only the backend-issued one-time proof authorizes password reset.
  const [resetToken, setResetToken] = useState("");
  const [resetExpiresAt, setResetExpiresAt] = useState(0);
  const clearResetProof = () => {
    setResetToken("");
    setResetExpiresAt(0);
  };
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // UI states
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [otpTimer, setOtpTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);

  // API hooks
  const [forgotPassword, { isLoading: isEmailLoading }] =
    useForgotPasswordMutation();
  const [verifyResetOTP, { isLoading: isOtpLoading }] =
    useVerifyResetOTPMutation();
  const [resetPassword, { isLoading: isResetLoading }] =
    useResetPasswordMutation();

  const busy = isEmailLoading || isOtpLoading || isResetLoading;
  const accountSelector = initialBaId ? { distributor_id: initialBaId } : {};

  const restartRecovery = (message: string) => {
    clearResetProof();
    setOtp("");
    setPassword("");
    setConfirmPassword("");
    setSuccess(null);
    setError(message);
    setCurrentStep("email");
  };

  // Timer for OTP resend
  useEffect(() => {
    let interval: ReturnType<typeof setTimeout>;
    if (isOpen && currentStep === "otp" && otpTimer > 0) {
      interval = setInterval(() => {
        setOtpTimer((prev) => prev - 1);
      }, 1000);
    } else if (otpTimer === 0) {
      setCanResend(true);
    }
    return () => clearInterval(interval);
  }, [isOpen, currentStep, otpTimer]);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setCurrentStep("email");
      setEmail(initialEmail);
      clearResetProof();
      setShowPassword(false);
      setShowConfirmPassword(false);
      setOtp("");
      setPassword("");
      setConfirmPassword("");
      setError(null);
      setSuccess(null);
      setOtpTimer(60);
      setCanResend(false);
    }
  }, [isOpen, initialEmail, initialBaId]);

  // Handle modal close
  const handleClose = () => {
    if (!busy) {
      clearResetProof();
      setOtp("");
      setPassword("");
      setConfirmPassword("");
      onClose();
    }
  };

  // Step 1: Send OTP to the registered address only.
  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setSuccess(null);
    const address = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError("Please enter a valid email address");
      return;
    }
    clearResetProof();
    setOtp("");
    try {
      const response = await forgotPassword({
        email: address,
        ...accountSelector,
      }).unwrap();
      if (response.status === true) {
        setEmail(address);
        setSuccess(OTP_SENT_MESSAGE);
        setCurrentStep("otp");
        setOtpTimer(60);
        setCanResend(false);
      } else {
        setError("Unable to request a verification code. Please try again.");
      }
    } catch (err: unknown) {
      setError(
        recoveryError(
          err,
          "Unable to request a verification code. Please try again.",
        ),
      );
    }
  };

  // Step 2: Verify OTP and obtain a one-time reset token.
  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setSuccess(null);
    clearResetProof();
    if (!/^\d{6}$/.test(otp)) {
      setError("Please enter a valid 6-digit OTP");
      return;
    }
    try {
      // Existing API uses a numeric OTP. Backend must generate six-digit numbers (100000–999999).
      const response = await verifyResetOTP({
        email,
        ...accountSelector,
        otp: Number(otp),
      }).unwrap();
      if (response.status !== true) {
        setError("Invalid or expired OTP. Please try again.");
        return;
      }
      const result = response as {
        status: boolean;
        reset_token?: unknown;
        expires_in?: unknown;
      };
      if (
        typeof result.reset_token !== "string" ||
        !/^[a-f0-9]{64}$/i.test(result.reset_token)
      ) {
        setError(
          "Unable to start secure password reset. Request a new OTP or contact support.",
        );
        return;
      }
      const ttl =
        typeof result.expires_in === "number" && result.expires_in > 0
          ? Math.min(result.expires_in, 300)
          : 300;
      setResetToken(result.reset_token);
      setResetExpiresAt(Date.now() + ttl * 1000);
      setOtp("");
      setSuccess("OTP verified successfully");
      setCurrentStep("reset");
    } catch (err: unknown) {
      if (recoveryCode(err) === "RESET_PROOF_REQUIRED") {
        restartRecovery("Verification expired. Please request a new OTP.");
      } else {
        setError(
          recoveryError(err, "Invalid or expired OTP. Please try again."),
        );
      }
    }
  };

  // Step 3: Submit the server-issued reset token; never send the consumed OTP.
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setSuccess(null);
    if (!resetToken || Date.now() >= resetExpiresAt) {
      restartRecovery("Verification expired. Request a new OTP.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (
      new TextEncoder().encode(password).length > 72 ||
      !/[a-z]/.test(password) ||
      !/[A-Z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      setError(
        "Use uppercase, lowercase, a number and a symbol. Maximum 72 bytes.",
      );
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    try {
      const payload = {
        email,
        ...accountSelector,
        reset_token: resetToken,
        password,
        password_confirmation: confirmPassword,
      };
      const response = await resetPassword(payload).unwrap();
      if (response.status === true) {
        clearResetProof();
        setOtp("");
        setPassword("");
        setConfirmPassword("");
        onSuccess?.(email);
        onClose();
      } else {
        setError(
          "Unable to reset password. Check the password requirements or request a new OTP.",
        );
      }
    } catch (err: unknown) {
      const code = recoveryCode(err);
      if (
        code === "RESET_PROOF_REQUIRED" ||
        code === "ACCOUNT_RECOVERY_REQUIRED" ||
        code === "IDENTITY_REVIEW_REQUIRED"
      ) {
        restartRecovery(recoveryError(err, "Please request a new OTP."));
      } else {
        setError(
          recoveryError(
            err,
            "Unable to reset password. Check the password requirements or request a new OTP.",
          ),
        );
      }
    }
  };

  // Resend OTP. Never prefill it from the API response.
  const handleResendOTP = async () => {
    if (busy || !canResend) return;
    setError(null);
    setSuccess(null);
    setCanResend(false);
    setOtpTimer(60);
    setOtp("");
    clearResetProof();
    try {
      const response = await forgotPassword({
        email,
        ...accountSelector,
      }).unwrap();
      if (response.status === true) {
        setSuccess(OTP_SENT_MESSAGE);
      } else {
        setError("Unable to request a verification code. Please try again.");
      }
    } catch (err: unknown) {
      setError(
        recoveryError(
          err,
          "Unable to request a verification code. Please try again.",
        ),
      );
    }
  };

  // Returning clears local verification and requires a fresh OTP request.
  const goBack = () => {
    if (busy) return;
    clearResetProof();
    setOtp("");
    setPassword("");
    setConfirmPassword("");
    setError(null);
    setSuccess(null);
    setCurrentStep("email");
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl max-w-md w-full mx-4 p-6 shadow-2xl relative animate-in slide-in-from-bottom-4 duration-300">
        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          disabled={isEmailLoading || isOtpLoading || isResetLoading}
          className="absolute right-4 top-4 text-gray-400 hover:text-gray-600 transition-colors rounded-full hover:bg-gray-100 p-1 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="text-center mb-6">
          <div className="flex items-center justify-center gap-2 mb-2">
            {currentStep !== "email" && (
              <button
                type="button"
                onClick={goBack}
                disabled={busy}
                className="text-gray-400 hover:text-gray-600 transition-colors p-1"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F9C744] to-[#E6B33D] flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(249,199,68,0.4)]">
              {currentStep === "email" && (
                <Mail className="w-6 h-6 text-[#06101E]" />
              )}
              {currentStep === "otp" && (
                <Key className="w-6 h-6 text-[#06101E]" />
              )}
              {currentStep === "reset" && (
                <Lock className="w-6 h-6 text-[#06101E]" />
              )}
            </div>
          </div>
          <h2 className="text-xl font-bold text-[#06101E]">
            {currentStep === "email" && "Forgot Password"}
            {currentStep === "otp" && "Verify OTP"}
            {currentStep === "reset" && "Reset Password"}
          </h2>
          <p className="text-gray-500 text-sm mt-1">
            {currentStep === "email" &&
              "Enter your email to receive a password reset OTP"}
            {currentStep === "otp" &&
              `Enter the code sent to ${email}, if eligible`}
            {currentStep === "reset" &&
              "Create a new password for your account"}
          </p>
        </div>

        {initialBaId && (
          <p className="mb-3 text-center text-xs text-gray-600">
            Recovering BA ID: <strong>{initialBaId}</strong>
          </p>
        )}
        {/* Error Message */}
        {error && (
          <div className="mb-4 bg-red-50 p-3 rounded-xl border border-red-200 text-sm text-red-700 flex items-start gap-2">
            <span className="text-lg flex-shrink-0">❌</span>
            <span>{error}</span>
          </div>
        )}

        {/* Success Message */}
        {success && (
          <div className="mb-4 bg-green-50 p-3 rounded-xl border border-green-200 text-sm text-green-700 flex items-start gap-2">
            <CheckCircle className="w-5 h-5 flex-shrink-0 text-green-500" />
            <span>{success}</span>
          </div>
        )}

        {/* Step 1: Email */}
        {currentStep === "email" && (
          <form onSubmit={handleSendOTP} className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              placeholder="Enter your registered email"
              required
              className="w-full h-12 px-4 text-black rounded-xl border-gray-200 focus:border-[#F9C744] focus:ring-2 focus:ring-[#F9C744]/20 transition-all duration-200"
              autoComplete="email"
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full bg-[#F9C744] hover:bg-[#E6B33D] text-[#06101E] font-semibold h-12 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all duration-200 shadow-[0_4px_12px_-4px_rgba(249,199,68,0.4)] hover:shadow-[0_8px_20px_-6px_rgba(249,199,68,0.5)]"
            >
              {isEmailLoading ? (
                <>
                  <svg
                    className="animate-spin h-5 w-5"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  Sending...
                </>
              ) : (
                "Send OTP →"
              )}
            </button>
          </form>
        )}

        {/* Step 2: OTP */}
        {currentStep === "otp" && (
          <form onSubmit={handleVerifyOTP} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Enter OTP
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={otp}
                  onChange={(e) =>
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="Enter 6-digit OTP"
                  className="flex-1 h-12 px-4 text-black rounded-xl border border-gray-200 focus:border-[#F9C744] focus:ring-2 focus:ring-[#F9C744]/20 transition-all duration-200 outline-none"
                  maxLength={6}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  disabled={busy}
                  autoFocus
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">
                {canResend ? (
                  <button
                    type="button"
                    onClick={handleResendOTP}
                    disabled={busy}
                    className="text-[#F9C744] hover:text-[#E6B33D] font-medium transition-colors"
                  >
                    Resend OTP
                  </button>
                ) : (
                  `Resend OTP in ${otpTimer}s`
                )}
              </span>
              <button
                type="button"
                onClick={goBack}
                disabled={busy}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                Change Email
              </button>
            </div>

            <button
              type="submit"
              disabled={busy || !/^\d{6}$/.test(otp)}
              className="w-full bg-[#F9C744] hover:bg-[#E6B33D] text-[#06101E] font-semibold h-12 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all duration-200 shadow-[0_4px_12px_-4px_rgba(249,199,68,0.4)] hover:shadow-[0_8px_20px_-6px_rgba(249,199,68,0.5)]"
            >
              {isOtpLoading ? (
                <>
                  <svg
                    className="animate-spin h-5 w-5"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  Verifying...
                </>
              ) : (
                "Verify OTP →"
              )}
            </button>
          </form>
        )}

        {/* Step 3: Reset Password */}
        {currentStep === "reset" && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="relative">
              <Input
                label="New Password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter new password"
                required
                className="w-full h-12 px-4 text-black rounded-xl border-gray-200 focus:border-[#F9C744] focus:ring-2 focus:ring-[#F9C744]/20 transition-all duration-200 pr-12"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-[46px] text-gray-400 hover:text-gray-600 transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="relative">
              <Input
                label="Confirm Password"
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                required
                className="w-full h-12 px-4 text-black rounded-xl border-gray-200 focus:border-[#F9C744] focus:ring-2 focus:ring-[#F9C744]/20 transition-all duration-200 pr-12"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-4 top-[46px] text-gray-400 hover:text-gray-600 transition-colors"
              >
                {showConfirmPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="text-xs text-gray-400 space-y-1">
              <p>Password must be at least 8 characters</p>
              <p>Use uppercase and lowercase letters, a number and a symbol.</p>
            </div>

            <button
              type="submit"
              disabled={
                busy ||
                !resetToken ||
                !password ||
                !confirmPassword ||
                password.length < 8 ||
                password !== confirmPassword
              }
              className="w-full bg-[#F9C744] hover:bg-[#E6B33D] text-[#06101E] font-semibold h-12 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all duration-200 shadow-[0_4px_12px_-4px_rgba(249,199,68,0.4)] hover:shadow-[0_8px_20px_-6px_rgba(249,199,68,0.5)]"
            >
              {isResetLoading ? (
                <>
                  <svg
                    className="animate-spin h-5 w-5"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  Resetting...
                </>
              ) : (
                "Reset Password →"
              )}
            </button>
          </form>
        )}

        {/* Footer */}
        <div className="mt-4 pt-4 border-t border-gray-100 text-center">
          <p className="text-xs text-gray-400">
            {currentStep === "email" &&
              "Enter your registered email to receive a verification code"}
            {currentStep === "otp" && "Check your email for the OTP code"}
            {currentStep === "reset" &&
              "Create a strong password for your account"}
          </p>
        </div>
      </div>
    </div>
  );
};

export default ForgotPasswordModal;
