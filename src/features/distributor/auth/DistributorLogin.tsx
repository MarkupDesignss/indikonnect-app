"use client";

import { ChristmasGreeting } from "@/components/seasonal/ChristmasDecor";

import React, { useEffect, useState } from "react";
import IdentityCorrectionModal, {
  readCorrectionChallenge,
  type CorrectionChallenge,
} from "@/components/common/IdentityCorrectionModal";
import Link from "next/link";
import Image from "next/image";

import { Input } from "@/components/common/Input";
import Logo from "../../../../public/indiekonnect-web/images/logo.png";
import { ROUTES } from "@/lib/constants/routes";
import ForgotPasswordModal from "@/features/distributor/auth/ForgotPasswordModal";
import ConstellationBackground from "@/components/common/ConstellationBackground";

import { useDistributorLoginMutation } from "@/lib/redux/api/distributor/distributorauthApis";

import {
  getCustomerDomain,
  getDistributorDomain,
  getAppType,
} from "@/lib/appConfig";

import {
  User,
  Eye,
  EyeOff,
  Shield,
  Users,
  TrendingUp,
  Sparkles,
  ArrowRight,
  User2,
} from "lucide-react";

const INVALID_LOGIN_MESSAGE =
  "Unable to sign in. Check your credentials or reset your password.";

const ACTIVE_ACCOUNT_COOKIE = "ik_testing_active_account";
const ACTIVE_ACCOUNT_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

const theme = {
  font: "'Inter', 'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
  gold: "#F9C744",
  goldDark: "#E6B33D",
  goldDeep: "#C9922A",
  navy: "#06101E",
  navySoft: "#0B1B2E",
};

interface LoginFormData {
  login: string;
  password: string;
  remember_me: boolean;
}

interface StarPoint {
  top: number;
  left: number;
  delay: number;
}

const STAR_POINTS: StarPoint[] = [
  { top: 8, left: 14, delay: 0.2 },
  { top: 16, left: 48, delay: 1.1 },
  { top: 24, left: 78, delay: 2.2 },
  { top: 36, left: 28, delay: 0.8 },
  { top: 43, left: 62, delay: 1.7 },
  { top: 55, left: 88, delay: 2.6 },
  { top: 64, left: 12, delay: 1.4 },
  { top: 72, left: 42, delay: 0.4 },
  { top: 81, left: 71, delay: 2.0 },
  { top: 90, left: 24, delay: 1.0 },
  { top: 18, left: 91, delay: 2.4 },
  { top: 48, left: 7, delay: 1.9 },
  { top: 59, left: 51, delay: 0.6 },
  { top: 76, left: 83, delay: 2.8 },
  { top: 94, left: 60, delay: 1.6 },
];

/* =========================================================
   SHARED ACTIVE ACCOUNT COOKIE

   Stores only account type + display name. Never store auth tokens here.
========================================================= */

const getSharedCookieDomain = () => {
  if (typeof window === "undefined") return "";

  const hostname = window.location.hostname.toLowerCase();
  const isIndieKonnectDomain =
    hostname === "testing.indiekonnect.com" || hostname.endsWith(".testing.indiekonnect.com");

  return isIndieKonnectDomain ? "; Domain=.testing.indiekonnect.com" : "";
};

const setDistributorActiveAccountCookie = (name?: string | null) => {
  if (typeof document === "undefined") return;

  try {
    const value = encodeURIComponent(
      JSON.stringify({
        type: "distributor",
        name: typeof name === "string" && name.trim() ? name.trim() : null,
      }),
    );

    const secureAttribute =
      window.location.protocol === "https:" ? "; Secure" : "";

    document.cookie =
      `${ACTIVE_ACCOUNT_COOKIE}=${value}; Path=/; Max-Age=${ACTIVE_ACCOUNT_COOKIE_MAX_AGE}; SameSite=Lax` +
      getSharedCookieDomain() +
      secureAttribute;
  } catch (error) {
    console.error("Unable to update shared account cookie:", error);
  }
};

const getProfileDisplayName = (profile: any): string | null => {
  if (!profile || typeof profile !== "object") return null;

  const candidates = [
    profile?.data?.user,
    profile?.user,
    profile?.data?.profile,
    profile?.profile,
    profile?.data,
    profile,
  ].filter((item) => item && typeof item === "object" && !Array.isArray(item));

  const keys = [
    "full_name",
    "fullname",
    "name",
    "display_name",
    "username",
    "distributor_name",
    "first_name",
    "firstName",
  ];

  for (const candidate of candidates) {
    for (const key of keys) {
      const value = candidate?.[key];
      if (typeof value === "string" && value.trim()) {
        if (key === "first_name" || key === "firstName") {
          const lastName =
            candidate?.last_name ||
            candidate?.lastName ||
            candidate?.lastname ||
            "";
          return `${value.trim()} ${String(lastName).trim()}`.trim();
        }
        return value.trim();
      }
    }
  }

  return null;
};

export const DistributorLogin: React.FC = () => {
  const [distributorLogin, { isLoading }] = useDistributorLoginMutation();

  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [offerRecovery, setOfferRecovery] = useState(false);
  const [correction, setCorrection] = useState<CorrectionChallenge | null>(
    null,
  );
  const [correctionOpen, setCorrectionOpen] = useState(false);

  const [formData, setFormData] = useState<LoginFormData>({
    login: "",
    password: "",
    remember_me: false,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  /* =====================================================
     MOUNT - RESTORE REMEMBERED LOGIN
  ===================================================== */

  useEffect(() => {
    setIsMounted(true);

    try {
      const savedLogin = localStorage.getItem("distributor_login");
      if (savedLogin) {
        setFormData((prev) => ({
          ...prev,
          login: savedLogin,
          remember_me: true,
        }));
      }
    } catch {
      // Ignore localStorage errors.
    }
  }, []);

  /* =====================================================
     VALIDATE FORM
  ===================================================== */

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    const loginValue = formData.login.trim();

    if (!loginValue) {
      newErrors.login = "Email or Distributor ID is required";
    } else if (
      loginValue.includes("@") &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginValue)
    ) {
      newErrors.login = "Please enter a valid email address";
    } else if (
      !loginValue.includes("@") &&
      !/^[A-Za-z0-9]+(?:-001)?$/i.test(loginValue)
    ) {
      newErrors.login = "Please enter a valid BA ID";
    }

    if (!formData.password) {
      newErrors.password = "Password is required";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  /* =====================================================
     HANDLE INPUT CHANGE
  ===================================================== */

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));

    if (errors[name]) {
      setErrors((prev) => {
        const nextErrors = { ...prev };
        delete nextErrors[name];
        return nextErrors;
      });
    }

    if (formError) setFormError(null);
    setOfferRecovery(false);
    setFormSuccess(null);
  };

  /* =====================================================
     HANDLE LOGIN
  ===================================================== */

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isLoading || correctionOpen) return;

    setFormError(null);
    setOfferRecovery(false);
    setFormSuccess(null);

    // Redirect to the Distributor app if this form was opened elsewhere.
    if (getAppType() !== "distributor") {
      const distributorDomain = getDistributorDomain().replace(/\/+$/, "");
      window.location.replace(`${distributorDomain}/distributor/login/`);
      return;
    }

    if (!validateForm()) return;

    try {
      // Clear only the current distributor token. Do not clear customer auth.
      localStorage.removeItem("distributor_token");
      localStorage.removeItem("distributor_refresh_token");

      // Token storage is handled by distributorAuthApi / TokenManager.
      const loginValue = formData.login.trim();
      const isEmail = loginValue.includes("@");
      const normalizedLogin = isEmail
        ? loginValue.toLowerCase()
        : loginValue.toUpperCase();
      // Keep login for compatibility with the existing RTK mutation contract.
      // The HTTP body must contain exactly one of email or distributor_id.
      const payload = {
        login: normalizedLogin,
        ...(isEmail
          ? { email: normalizedLogin }
          : { distributor_id: normalizedLogin }),
        password: formData.password,
      };
      const response = await distributorLogin(payload).unwrap();

      if (response.status !== true) {
        setFormError(INVALID_LOGIN_MESSAGE);
        setOfferRecovery(true);
        return;
      }

      const accessToken =
        (response as any)?.access_token || (response as any)?.token;

      if (!accessToken) {
        setFormError("Unable to complete sign-in. Please try again later.");
        setOfferRecovery(true);
        return;
      }

      // Fail closed if an older backend still returns the former advisory response.
      if ((response as any)?.contact_review_required === true) {
        localStorage.removeItem("distributor_token");
        localStorage.removeItem("distributor_refresh_token");
        setFormError(
          "Account contact details require correction. Please contact support.",
        );
        setFormData((prev) => ({ ...prev, password: "" }));
        return;
      }
      // Save Distributor profile for Header profile name/avatar.
      const distributorProfile = (response as any)?.distributor_profile;

      if (distributorProfile) {
        localStorage.setItem(
          "distributor_profile",
          JSON.stringify(distributorProfile),
        );
      } else {
        localStorage.removeItem("distributor_profile");
      }

      // Remember login ID when requested.
      if (formData.remember_me) {
        localStorage.setItem("distributor_login", formData.login.trim());
      } else {
        localStorage.removeItem("distributor_login");
      }

      // Mark Distributor as the active account only after API login succeeds.
      // This cookie contains no access token and is shared with the Customer app.
      const distributorName =
        getProfileDisplayName((response as any)?.user) ||
        getProfileDisplayName(distributorProfile);
      setDistributorActiveAccountCookie(distributorName);

      redirectToPortal();
    } catch (err: unknown) {
      const next = readCorrectionChallenge(err);
      if (next) {
        setCorrection(next);
        setCorrectionOpen(true);
        setOfferRecovery(false);
        setFormData((prev) => ({ ...prev, password: "" }));
        return;
      }
      const apiError = err as {
        status?: number | string;
        originalStatus?: number;
        data?: { code?: string };
      } | null;

      // RTK Query may return PARSING_ERROR with the original HTTP status.
      const status =
        apiError?.status === "PARSING_ERROR"
          ? apiError.originalStatus
          : apiError?.status;
      const code = apiError?.data?.code;

      // Offer recovery without revealing whether an account exists.
      // Never send OTP automatically.
      setOfferRecovery(true);

      if (code === "IDENTITY_REVIEW_REQUIRED") {
        setOfferRecovery(false);
        setFormError(
          "Account ownership requires verification. Please contact support.",
        );
      } else if (code === "ACCOUNT_RECOVERY_REQUIRED" || status === 409) {
        setOfferRecovery(false);
        setFormError(
          formData.login.includes("@")
            ? "Unable to sign in with this email. Please use your BA ID and password or contact support."
            : "Unable to sign in with this BA ID. Please contact support to verify account ownership.",
        );
      } else if (status === 429) {
        setOfferRecovery(false);
        setFormError("Too many sign-in attempts. Please try again later.");
      } else if (status === 401 || code === "INVALID_CREDENTIALS") {
        setFormError(INVALID_LOGIN_MESSAGE);
      } else if (status === 400 || status === 422) {
        setFormError(
          "Unable to sign in. Check your login details or reset your password.",
        );
      } else if (status === 403) {
        setOfferRecovery(false);
        setFormError(
          "Unable to sign in. If the problem continues, contact support.",
        );
      } else {
        setFormError(
          "Unable to sign in right now. Try again later or reset your password if you cannot access your account.",
        );
      }
    }
  };

  /* =====================================================
     FORGOT PASSWORD
  ===================================================== */

  const redirectToPortal = () => {
    const distributorDomain = getDistributorDomain().replace(/\/+$/, "");
    window.location.replace(`${distributorDomain}/home/`);
  };

  const openForgotPassword = () => {
    if (isLoading || correctionOpen) return;
    setFormSuccess(null);
    setShowForgotPassword(true);
  };

  const handlePasswordResetSuccess = (email?: string) => {
    setShowForgotPassword(false);
    setFormError(null);
    setOfferRecovery(false);
    setErrors({});
    setShowPassword(false);
    setFormData((prev) => ({
      ...prev,
      login:
        prev.login.trim() && !prev.login.includes("@")
          ? prev.login
          : email || prev.login,
      password: "",
    }));
    setFormSuccess(
      "Password updated successfully. Sign in with your updated password.",
    );
  };

  /* =====================================================
     CUSTOMER LOGIN
  ===================================================== */

  const handleCustomerLogin = () => {
    const customerDomain = getCustomerDomain().replace(/\/+$/, "");
    window.location.assign(`${customerDomain}/login/`);
  };

  /* =====================================================
     FEATURES
  ===================================================== */

  const features = [
    { icon: TrendingUp, label: "Real-time commission tracking" },
    { icon: Users, label: "Network growth analytics" },
    { icon: Sparkles, label: "Product catalog access" },
    { icon: Shield, label: "Support & training resources" },
  ];

  /* =====================================================
     UI
  ===================================================== */

  return (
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
      className="flex min-h-screen items-center justify-center bg-[#FAF8F4] px-4 py-8"
    >
      <ConstellationBackground
        starColor="#F9C744"
        starCount={55}
        connectionDistance={22}
        animationSpeed={1.2}
        showParticles={true}
        particleCount={20}
        showShootingStars={true}
        shootingStarCount={5}
        glowIntensity={1.2}
        interactive={true}
      />

      <div className="mx-auto w-full max-w-4xl">
        <div className="relative overflow-hidden rounded-[28px] border border-[var(--navy)]/[0.06] bg-white/90 shadow-[0_20px_60px_-15px_rgba(6,16,30,0.15)] backdrop-blur-xl">
          {/* AMBIENT GLOW */}
          <div className="pointer-events-none absolute inset-x-0 -top-10 flex justify-center">
            <div className="h-60 w-60 rounded-full bg-[radial-gradient(circle,_rgba(249,199,68,0.25)_0%,_rgba(249,199,68,0)_70%)] blur-2xl" />
          </div>

          <div className="relative grid grid-cols-1 lg:grid-cols-5">
            {/* LEFT PANEL */}
            <div className="relative flex min-h-[400px] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0F2038] via-[#06101E] to-[#030810] p-8 lg:col-span-2 lg:min-h-[600px] lg:p-10">
              <div className="absolute inset-0 opacity-[0.03]">
                <div
                  className="absolute inset-0"
                  style={{
                    backgroundImage:
                      "radial-gradient(circle at 20% 50%, #F9C744 1px, transparent 1px)",
                    backgroundSize: "40px 40px",
                  }}
                />
              </div>

              <div className="absolute -right-20 -top-20 h-96 w-96 rounded-full bg-[#F9C744]/5 blur-3xl" />
              <div className="absolute -bottom-20 -left-20 h-80 w-80 rounded-full bg-[#F9C744]/5 blur-3xl" />

              {isMounted && (
                <div className="absolute inset-0 opacity-10">
                  {STAR_POINTS.map((pos, index) => (
                    <div
                      key={`dot-${index}`}
                      className="absolute h-1.5 w-1.5 rounded-full bg-[#F9C744]"
                      style={{
                        top: `${pos.top}%`,
                        left: `${pos.left}%`,
                        animation: `pulse 3s ease-in-out ${pos.delay}s infinite`,
                      }}
                    />
                  ))}
                </div>
              )}

              <style>{`
                @keyframes pulse {
                  0%, 100% { opacity: 0.2; transform: scale(1); }
                  50% { opacity: 0.8; transform: scale(1.5); }
                }
              `}</style>

              {/* BRAND */}
              <div className="relative z-10">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl border border-white/10 bg-white/10 p-2.5 backdrop-blur-sm">
                    <Image
                      src={Logo}
                      alt="Indiekonnect Logo"
                      width={32}
                      height={32}
                    />
                  </div>
                  <span className="text-[10px] font-light uppercase tracking-[0.2em] text-white/40">
                    Indiekonnect
                  </span>
                </div>
              </div>

              {/* CENTER CONTENT */}
              <div className="relative z-10 py-6">
                <div className="space-y-6">
                  <div className="h-1 w-12 rounded-full bg-gradient-to-r from-[#F9C744] to-[#E6B33D]" />

                  <h2 className="text-2xl font-bold leading-tight text-white lg:text-3xl">
                    Welcome
                    <br />
                    <span className="text-[#F9C744]">Distributor</span>
                  </h2>

                  <p className="text-sm leading-relaxed text-[#8291A6]">
                    Access your partner dashboard to manage commissions, track
                    sales, and grow your network.
                  </p>

                  <div className="space-y-2.5">
                    {features.map((feature, index) => (
                      <div
                        key={index}
                        className="group flex cursor-default items-center gap-3 text-xs text-[#5C6B80]"
                      >
                        <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg bg-[#F9C744]/10 transition-colors duration-300 group-hover:bg-[#F9C744]/20">
                          <feature.icon className="h-3.5 w-3.5 text-[#F9C744]" />
                        </div>
                        <span className="transition-colors duration-300 group-hover:text-white/80">
                          {feature.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* STATS */}
              <div className="relative z-10 grid grid-cols-3 gap-4 border-t border-white/5 pt-4 text-xs">
                <div>
                  <p className="text-lg font-semibold text-white">500+</p>
                  <p className="text-[10px] text-[#5C6B80]">Brands Available</p>
                </div>
                <div className="border-l border-white/5 pl-4">
                  <p className="text-lg font-semibold text-white">200+</p>
                  <p className="text-[10px] text-[#5C6B80]">Distributors</p>
                </div>
                <div className="border-l border-white/5 pl-4">
                  <p className="text-lg font-semibold text-white">98%</p>
                  <p className="text-[10px] text-[#5C6B80]">Satisfaction</p>
                </div>
              </div>
            </div>

            {/* RIGHT PANEL - LOGIN */}
            <div className="flex flex-col justify-center p-8 lg:col-span-3 lg:p-10">
              {/* MOBILE HEADING */}
              <div className="mb-6 text-center lg:hidden">
                <div className="mb-3 flex justify-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--gold)] via-[var(--gold-dark)] to-[var(--gold-deep)] shadow-[0_8px_20px_-6px_rgba(249,199,68,0.55)]">
                    <User className="h-7 w-7 text-[var(--navy)]" />
                  </div>
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-[var(--navy)]">
                  Welcome Back
                </h2>
                <p className="mt-1 text-sm font-medium text-gray-500">
                  Sign in to access your distributor dashboard
                </p>
              </div>

              {/* DESKTOP HEADING */}
              <div className="mb-8 hidden lg:block">
                <div className="mb-1 flex items-center gap-3">
                  <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--gold)] via-[var(--gold-dark)] to-[var(--gold-deep)] shadow-[0_8px_20px_-6px_rgba(249,199,68,0.55)]">
                    <User className="h-5 w-5 text-[var(--navy)]" />
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight text-[var(--navy)]">
                    Welcome Back
                  </h2>
                </div>
                <p className="ml-14 text-sm font-medium text-gray-500">
                  Sign in to access your distributor dashboard
                </p>
              </div>

              {/* FORM ERROR */}
              {formError && (
                <div className="mb-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50/80 p-4 text-sm font-medium text-red-700 backdrop-blur-sm">
                  <span className="flex-shrink-0 text-lg">❌</span>
                  <div role="alert">
                    <span>{formError}</span>
                    {offerRecovery && (
                      <button
                        type="button"
                        onClick={openForgotPassword}
                        className="mt-2 block font-semibold underline"
                      >
                        Reset password
                      </button>
                    )}
                  </div>
                </div>
              )}

              {formSuccess && (
                <div
                  role="status"
                  className="mb-5 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
                >
                  {formSuccess}
                </div>
              )}

              {/* LOGIN FORM */}
              <ChristmasGreeting compact />
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* LOGIN */}
                <div>
                  <Input
                    label="Email or BA ID"
                    name="login"
                    type="text"
                    value={formData.login}
                    onChange={handleChange}
                    error={errors.login}
                    placeholder="Enter Email or BA ID"
                    helperText="If you share an email or phone with another account, sign in using your own BA ID."
                    required
                    className="h-14 w-full rounded-xl border-gray-200 px-4 text-black transition-all duration-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20"
                    autoComplete="username"
                  />
                </div>

                {/* PASSWORD */}
                <div>
                  <div className="relative">
                    <Input
                      label="Password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      value={formData.password}
                      onChange={handleChange}
                      error={errors.password}
                      placeholder="Enter your password"
                      required
                      className="h-14 w-full rounded-xl border-gray-200 px-4 pr-12 text-black transition-all duration-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-4 top-[46px] text-gray-400 transition-colors duration-200 hover:text-gray-600"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="h-5 w-5" />
                      ) : (
                        <Eye className="h-5 w-5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* FORGOT PASSWORD */}
                <div className="flex items-end justify-end">
                  <button
                    type="button"
                    onClick={openForgotPassword}
                    className="text-sm font-semibold text-[var(--gold-deep)] transition-colors duration-200 hover:text-[var(--gold-dark)] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>

                {/* SIGN IN */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[var(--gold)] font-semibold text-[var(--navy)] shadow-[0_8px_20px_-6px_rgba(249,199,68,0.5)] transition-all duration-200 hover:scale-[1.02] hover:bg-[var(--gold-dark)] hover:shadow-[0_12px_28px_-8px_rgba(249,199,68,0.6)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isLoading ? (
                    <>
                      <svg
                        className="h-5 w-5 animate-spin"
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
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        />
                      </svg>
                      Signing In...
                    </>
                  ) : (
                    "Sign In →"
                  )}
                </button>

                {/* REGISTER */}
                <div className="pt-2 text-center">
                  <p className="text-sm font-medium text-gray-500">
                    Don&apos;t have an account?{" "}
                    <Link
                      href={ROUTES.auth.distributor.register}
                      className="font-semibold text-[var(--gold-deep)] transition-colors duration-200 hover:text-[var(--gold-dark)] hover:underline"
                    >
                      Register here
                    </Link>
                  </p>
                </div>

                <button
                  type="button"
                  className="w-full text-sm font-medium text-[#C9922A] underline"
                  onClick={() => {
                    setCorrection(null);
                    setCorrectionOpen(true);
                  }}
                >
                  Have a correction code from support?
                </button>

                {/* SECURITY */}
                <div className="flex items-center justify-center gap-2 pt-2">
                  <Shield className="h-3.5 w-3.5 text-gray-400" />
                  <p className="text-xs font-medium text-gray-400">
                    Secure login · Protected by encryption
                  </p>
                </div>

                {/* CUSTOMER LOGIN */}
                <div className="mt-4 border-t border-gray-100 pt-4 sm:pt-6">
                  <button
                    type="button"
                    onClick={handleCustomerLogin}
                    className="group flex w-full items-center justify-center gap-2 text-sm font-medium text-gray-500 transition-colors duration-200 hover:text-[var(--gold-deep)]"
                  >
                    <User2 className="h-4 w-4 text-gray-400 transition-colors duration-200 group-hover:text-[var(--gold-deep)]" />
                    <span>Login as Customer</span>
                    <ArrowRight className="h-3.5 w-3.5 -translate-x-2 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
                  </button>
                  <p className="mt-1.5 text-center text-[10px] text-gray-400">
                    Track deliveries, reorder products
                  </p>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {correctionOpen && (
        <IdentityCorrectionModal
          initial={correction}
          onClose={() => {
            setCorrection(null);
            setCorrectionOpen(false);
          }}
          onCompleted={(remaining) => {
            setCorrection(null);
            setCorrectionOpen(false);
            setFormError(null);
            setFormData((prev) => ({ ...prev, password: "" }));
            setFormSuccess(
              remaining.length
                ? "Contact updated. Please contact support for remaining conflicts."
                : "Contact updated. Sign in again with your current BA ID or email.",
            );
          }}
        />
      )}
      {/* FORGOT PASSWORD */}
      <ForgotPasswordModal
        isOpen={showForgotPassword}
        onClose={() => setShowForgotPassword(false)}
        initialEmail={
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.login.trim())
            ? formData.login.trim()
            : ""
        }
        initialBaId={
          /^[A-Za-z0-9]+(?:-001)?$/i.test(formData.login.trim())
            ? formData.login.trim().toUpperCase()
            : ""
        }
        onSuccess={handlePasswordResetSuccess}
      />
    </div>
  );
};

export default DistributorLogin;
