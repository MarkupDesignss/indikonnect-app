"use client";

import { ChristmasGreeting } from "@/components/seasonal/ChristmasDecor";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useDispatch } from "react-redux";
import { Input } from "@/components/common/Input";
import { PhoneInput } from "@/components/common/PhoneInput";
import "@/components/common/Button";
import { Logo } from "@/components/common/Logo";
import Link from "next/link";
import { ROUTES } from "@/lib/constants/routes";
import ConstellationBackground from "@/components/common/ConstellationBackground";
import { useConfirmRegistrationMutation } from "@/lib/redux/api/authApi";
import { useGetContentsQuery } from "@/lib/redux/api/Home/contentApi";
import { showToast } from "@/lib/slices/toastSlice";
import {
  Shield,
  CheckCircle,
  ArrowRight,
  Users,
  Sparkles,
  ArrowLeft,
  X,
  FileText,
  Loader2,
  AlertCircle,
} from "lucide-react";

/* =========================================================
   THEME
========================================================= */

const normalizeIndianPhone = (value: string): string => {
  if (!/^[+0-9\s().-]+$/.test(value.trim())) return "";
  let digits = value.replace(/\D/g, "");
  if (digits.length === 14 && digits.startsWith("0091"))
    digits = digits.slice(4);
  else if (digits.length === 12 && digits.startsWith("91"))
    digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0"))
    digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : "";
};

const customerError = (value: unknown, fallback: string): string => {
  const error = value as {
    status?: number | string;
    data?: {
      message?: string;
      errors?: Record<string, string[] | string>;
      code?: string;
    };
    message?: string;
    errors?: Record<string, string[] | string>;
  } | null;
  if (error?.status === 429)
    return "Too many attempts. Please try again later.";
  const body = error?.data ?? error;
  const first = Object.values(body?.errors ?? {})
    .flat()
    .find((v) => typeof v === "string" && v.trim());
  return (
    (typeof body?.message === "string" && body.message.trim()) ||
    first ||
    fallback
  );
};

const theme = {
  font: "'Inter', 'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
  gold: "#F9C744",
  goldDark: "#E6B33D",
  goldDeep: "#C9922A",
  navy: "#06101E",
  navySoft: "#0B1B2E",
};

/* =========================================================
   TYPES
========================================================= */

interface CustomerRegistrationFormProps {
  onBack?: () => void;
  phoneNumber?: string;
}

interface ContentBlock {
  id?: number;
  heading?: string | null;
  short_description?: string | null;
  description?: string | null;
  sort_order?: number;
}

interface ContentPage {
  id?: number;
  title?: string;
  slug?: string;
  status?: string;
  version?: string;
  blocks?: ContentBlock[];
}

type PolicySlug = "terms-of-use" | "privacy-policy";

/* =========================================================
   API RESPONSE NORMALIZER

   Handles these possible response structures:

   1. { success: true, data: [...] }
   2. { data: { success: true, data: [...] } }
   3. [...] (if transformResponse returns the array)
========================================================= */

const extractContentPages = (response: unknown): ContentPage[] => {
  if (!response) return [];

  const value = response as any;

  if (Array.isArray(value)) {
    return value;
  }

  if (Array.isArray(value?.data)) {
    return value.data;
  }

  if (Array.isArray(value?.data?.data)) {
    return value.data.data;
  }

  if (Array.isArray(value?.data?.data?.data)) {
    return value.data.data.data;
  }

  return [];
};

/* =========================================================
   POLICY MODAL
========================================================= */

interface PolicyModalProps {
  open: boolean;
  onClose: () => void;
  policySlug: PolicySlug | null;
  page?: ContentPage;
  isLoading: boolean;
  isError: boolean;
}

const PolicyModal: React.FC<PolicyModalProps> = ({
  open,
  onClose,
  policySlug,
  page,
  isLoading,
  isError,
}) => {
  useEffect(() => {
    if (!open) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open, onClose]);

  const sortedBlocks = useMemo(() => {
    return [...(page?.blocks || [])].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
    );
  }, [page]);

  if (!open || !policySlug) return null;

  const fallbackTitle =
    policySlug === "terms-of-use" ? "Terms of Service" : "Privacy Policy";

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#06101E]/65 backdrop-blur-sm p-3 sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="policy-modal-title"
        className="relative flex w-full max-w-4xl max-h-[90vh] flex-col overflow-hidden rounded-2xl sm:rounded-3xl border border-gray-200 bg-white shadow-[0_25px_100px_-20px_rgba(0,0,0,0.4)]"
      >
        {/* Modal Header */}
        <div className="relative flex items-center justify-between gap-4 border-b border-gray-100 bg-gradient-to-r from-[#FFFDF6] via-white to-[#FFF9E9] px-5 py-4 sm:px-7 sm:py-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F9C744]/20 text-[#C9922A]">
              <FileText className="h-5 w-5" />
            </div>

            <div className="min-w-0">
              <h2
                id="policy-modal-title"
                className="truncate text-base sm:text-lg font-bold text-[#06101E]"
              >
                {page?.title || fallbackTitle}
              </h2>

              <p className="mt-0.5 text-[11px] sm:text-xs text-gray-500">
                IndieKonnect Policies & Information
                {page?.version ? ` · Version ${page.version}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close policy"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 transition-all hover:border-red-200 hover:bg-red-50 hover:text-red-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-8 sm:py-7">
          {isLoading ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center gap-3">
              <Loader2 className="h-9 w-9 animate-spin text-[#C9922A]" />
              <p className="text-sm font-medium text-gray-500">
                Loading policy information...
              </p>
            </div>
          ) : isError ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
                <AlertCircle className="h-6 w-6 text-red-500" />
              </div>

              <h3 className="text-base font-semibold text-gray-800">
                Unable to load policy
              </h3>

              <p className="max-w-sm text-sm text-gray-500">
                Something went wrong while fetching this information. Please try
                again later.
              </p>
            </div>
          ) : !page || sortedBlocks.length === 0 ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-50">
                <FileText className="h-6 w-6 text-amber-600" />
              </div>

              <h3 className="text-base font-semibold text-gray-800">
                Policy content not available
              </h3>

              <p className="max-w-sm text-sm text-gray-500">
                The requested policy has not been published yet.
              </p>
            </div>
          ) : (
            <div className="space-y-7">
              {sortedBlocks.map((block, index) => (
                <section key={block.id ?? index} className="policy-content">
                  {block.heading && (
                    <div
                      className="mb-3 text-[#06101E]"
                      dangerouslySetInnerHTML={{
                        __html: block.heading,
                      }}
                    />
                  )}

                  {block.short_description && (
                    <div
                      className="mb-4 text-sm font-medium leading-7 text-gray-600"
                      dangerouslySetInnerHTML={{
                        __html: block.short_description,
                      }}
                    />
                  )}

                  {block.description && (
                    <div
                      className="text-sm leading-7 text-gray-600"
                      dangerouslySetInnerHTML={{
                        __html: block.description,
                      }}
                    />
                  )}
                </section>
              ))}
            </div>
          )}

          <style jsx>{`
            .policy-content :global(h1) {
              font-size: 1.45rem;
              font-weight: 800;
              line-height: 1.4;
              color: #06101e;
              margin: 0 0 1rem;
            }

            .policy-content :global(h2) {
              font-size: 1.2rem;
              font-weight: 750;
              line-height: 1.5;
              color: #06101e;
              margin: 1.5rem 0 0.75rem;
            }

            .policy-content :global(h3) {
              font-size: 1rem;
              font-weight: 750;
              line-height: 1.6;
              color: #172b45;
              margin: 1.4rem 0 0.65rem;
            }

            .policy-content :global(h4) {
              font-size: 0.92rem;
              font-weight: 700;
              color: #172b45;
              margin: 1.1rem 0 0.5rem;
            }

            .policy-content :global(p) {
              margin: 0 0 0.85rem;
              color: #5b6472;
              line-height: 1.85;
              overflow-wrap: anywhere;
            }

            .policy-content :global(ul) {
              list-style: disc;
              padding-left: 1.5rem;
              margin: 0.5rem 0 1rem;
            }

            .policy-content :global(ol) {
              list-style: decimal;
              padding-left: 1.5rem;
              margin: 0.5rem 0 1rem;
            }

            .policy-content :global(li) {
              padding-left: 0.2rem;
              margin-bottom: 0.45rem;
              color: #5b6472;
              line-height: 1.8;
            }

            .policy-content :global(strong),
            .policy-content :global(b) {
              color: #172b45;
              font-weight: 700;
            }

            .policy-content :global(a) {
              color: #a87916;
              text-decoration: underline;
              text-underline-offset: 3px;
            }

            .policy-content :global(table) {
              width: 100%;
              border-collapse: collapse;
              margin: 1rem 0;
              font-size: 0.85rem;
            }

            .policy-content :global(th),
            .policy-content :global(td) {
              border: 1px solid #e5e7eb;
              padding: 0.65rem;
              text-align: left;
            }

            .policy-content :global(th) {
              background: #fff9e9;
              color: #172b45;
              font-weight: 700;
            }

            .policy-content :global(img) {
              max-width: 100%;
              height: auto;
              border-radius: 0.75rem;
            }
          `}</style>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-gray-100 bg-gray-50/80 px-5 py-3.5 sm:px-7">
          <p className="text-[10px] sm:text-xs text-gray-400">
            IndieKonnect · Official Policy
          </p>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#06101E] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#142b46]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

/* =========================================================
   CUSTOMER REGISTRATION FORM
========================================================= */

export const CustomerRegistrationForm: React.FC<
  CustomerRegistrationFormProps
> = ({ onBack, phoneNumber: propPhoneNumber }) => {
  const router = useRouter();
  const dispatch = useDispatch();
  const searchParams = useSearchParams();

  const [confirmRegistration, { isLoading: isSubmitting }] =
    useConfirmRegistrationMutation();

  // CMS contents API
  const {
    data: contentsResponse,
    isLoading: isContentsLoading,
    isError: isContentsError,
  } = useGetContentsQuery();

  const contentPages = useMemo(
    () => extractContentPages(contentsResponse),
    [contentsResponse],
  );

  // Policy popup state
  const [activePolicy, setActivePolicy] = useState<PolicySlug | null>(null);

  const activePolicyPage = useMemo(() => {
    if (!activePolicy) return undefined;

    return contentPages.find(
      (page) =>
        page.slug?.toLowerCase() === activePolicy &&
        page.status?.toLowerCase() === "published",
    );
  }, [activePolicy, contentPages]);

  const openPolicy = (slug: PolicySlug) => {
    setActivePolicy(slug);
  };

  const closePolicy = () => {
    setActivePolicy(null);
  };

  // Registration states
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [verifiedPhone, setVerifiedPhone] = useState<string>("");
  const [isPhoneVerified, setIsPhoneVerified] = useState<boolean>(false);
  const [isPageLoading, setIsPageLoading] = useState(true);

  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    phone: "",
    country: "India",
    terms_condition: false,
    account_type: "customer" as const,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const submitLock = useRef(false);
  const completedRef = useRef(false);

  /* =========================================================
     PHONE HELPERS
  ========================================================= */

  /* =========================================================
     BACK TO LOGIN
  ========================================================= */

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }

    if (typeof window !== "undefined") {
      localStorage.removeItem("temp_token");
      localStorage.removeItem("verified_phone");
      localStorage.removeItem("customer_otp");
      localStorage.removeItem("customer_phone");

      sessionStorage.removeItem("temp_token");
      sessionStorage.removeItem("verified_phone");
      sessionStorage.removeItem("customer_phone");
    }

    router.push(ROUTES.auth.customer.login);
  };

  /* =========================================================
     CHECK OTP VERIFICATION
  ========================================================= */

  useEffect(() => {
    // URL/props alone do not prove OTP verification. Require a matching token/phone pair.
    const supplied = [propPhoneNumber, searchParams.get("phone")].filter(
      Boolean,
    ) as string[];
    const proofs = [sessionStorage, localStorage].map((storage) => ({
      token: storage.getItem("temp_token"),
      phone: normalizeIndianPhone(storage.getItem("verified_phone") || ""),
    }));
    const proof = proofs.find(
      (candidate) =>
        candidate.token &&
        candidate.phone &&
        supplied.every(
          (value) => normalizeIndianPhone(value) === candidate.phone,
        ),
    );
    if (!proof || !proof.token) {
      setTempToken(null);
      setIsPhoneVerified(false);
      setFormError("Please verify your phone number first.");
      dispatch(
        showToast({
          message: "Please verify your phone number first.",
          type: "error",
        }),
      );
      router.replace(ROUTES.auth.customer.login);
      return;
    }
    const digits = proof.phone.slice(3);
    setTempToken(proof.token);
    setVerifiedPhone(digits);
    setIsPhoneVerified(true);
    setFormData((prev) => ({ ...prev, phone: digits }));
    setIsPageLoading(false);
  }, [propPhoneNumber, router, searchParams, dispatch]);

  /* =========================================================
     FORM VALIDATION
  ========================================================= */

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.full_name.trim()) {
      newErrors.full_name = "Full name is required";
    } else if (formData.full_name.trim().split(/\s+/).length < 2) {
      newErrors.full_name = "Please enter your full name (First and Last name)";
    }

    if (!formData.email.trim()) {
      newErrors.email = "Email address is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      newErrors.email = "Please enter a valid email address";
    }

    const cleanPhone = normalizeIndianPhone(formData.phone);

    if (!formData.phone) {
      newErrors.phone = "Phone number is required";
    } else if (
      !cleanPhone ||
      cleanPhone !== normalizeIndianPhone(verifiedPhone)
    ) {
      newErrors.phone = "Please enter a valid 10-digit phone number";
    }

    if (!formData.country) {
      newErrors.country = "Country is required";
    }

    if (!formData.terms_condition) {
      newErrors.terms_condition =
        "You must accept the Terms of Service and Privacy Policy";
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  /* =========================================================
     SUBMIT REGISTRATION
  ========================================================= */

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (submitLock.current || completedRef.current || isSubmitting) return;
    if (!validateForm()) return;

    if (!tempToken || !isPhoneVerified) {
      const message = "Session expired. Please verify your phone number again.";

      setFormError(message);

      dispatch(
        showToast({
          message,
          type: "error",
        }),
      );

      setTimeout(() => {
        router.push(ROUTES.auth.customer.login);
      }, 2000);

      return;
    }

    setFormError(null);
    setSuccessMessage(null);

    const phoneForApi = normalizeIndianPhone(verifiedPhone);
    if (!phoneForApi || phoneForApi !== normalizeIndianPhone(formData.phone)) {
      setFormError("Please verify your phone number again.");
      return;
    }
    submitLock.current = true;

    try {
      const requestBody = {
        email: formData.email.trim().toLowerCase(),
        account_type: "customer",
        temp_token: tempToken,
        full_name: formData.full_name.trim(),
        phone: phoneForApi,
        country: formData.country,
        terms_condition: formData.terms_condition ? "1" : "0",
      };

      const result = await confirmRegistration(requestBody).unwrap();

      if (result.status && result.token) {
        completedRef.current = true;
        dispatch(
          showToast({
            message: result.message || "Account created successfully!",
            type: "success",
          }),
        );

        localStorage.setItem("auth_token", result.token);

        const response = result as typeof result & { user?: unknown };
        const registeredUser = response.user || result.data?.user;
        if (registeredUser) {
          localStorage.setItem("user_data", JSON.stringify(registeredUser));
        } else {
          localStorage.removeItem("user_data");
        }

        // Clear temporary OTP data
        localStorage.removeItem("temp_token");
        localStorage.removeItem("verified_phone");
        localStorage.removeItem("customer_otp");
        localStorage.removeItem("customer_phone");

        sessionStorage.removeItem("temp_token");
        sessionStorage.removeItem("verified_phone");
        sessionStorage.removeItem("customer_phone");

        setSuccessMessage(
          "Account created successfully! Redirecting to dashboard...",
        );

        setTimeout(() => {
          router.push(ROUTES.customer.dashboard);
        }, 1500);
      } else {
        const errorMsg =
          result.message || "Registration failed. Please try again.";

        setFormError(errorMsg);

        dispatch(
          showToast({
            message: errorMsg,
            type: "error",
          }),
        );
      }
    } catch (err: unknown) {
      const message = customerError(
        err,
        "Registration failed. Please try again later.",
      );
      const response = err as {
        data?: { code?: string; errors?: Record<string, string[] | string> };
      } | null;
      const fields: Record<string, string> = {};
      for (const [key, value] of Object.entries(response?.data?.errors || {})) {
        if (
          [
            "email",
            "phone",
            "full_name",
            "country",
            "terms_condition",
          ].includes(key)
        ) {
          fields[key] = Array.isArray(value) ? value.join(" ") : value;
        }
      }
      if (
        ["DUPLICATE_EMAIL", "EMAIL_ALREADY_IN_USE"].includes(
          response?.data?.code || "",
        )
      )
        fields.email = fields.email || message;
      if (response?.data?.code === "DUPLICATE_PHONE")
        fields.phone = fields.phone || message;
      setErrors((prev) => ({ ...prev, ...fields }));
      setFormError(message);
      dispatch(showToast({ message, type: "error" }));
    } finally {
      submitLock.current = false;
    }
  };

  /* =========================================================
     INPUT CHANGE
  ========================================================= */

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFormError(null);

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

  /* =========================================================
     PHONE CHANGE
  ========================================================= */

  const handlePhoneChange = (value: string) => {
    if (isPhoneVerified) return;
    let cleanedValue = value;

    if (cleanedValue.startsWith("+91")) {
      cleanedValue = cleanedValue.replace(/^\+91/, "");
    }

    setFormData((prev) => ({
      ...prev,
      phone: cleanedValue,
    }));

    if (errors.phone) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors.phone;
        return newErrors;
      });
    }
  };

  /* =========================================================
     LEFT PANEL FEATURES
  ========================================================= */

  const features = [
    { icon: Sparkles, label: "Easy ordering & reordering" },
    { icon: Shield, label: "Real-time delivery tracking" },
    { icon: CheckCircle, label: "Secure & trusted platform" },
  ];

  /* =========================================================
     LOADING STATE
  ========================================================= */

  if (isPageLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F4]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-[var(--gold)] border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-500 text-sm font-medium">Loading...</p>
        </div>
      </div>
    );
  }

  /* =========================================================
     MAIN UI
  ========================================================= */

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
      className="min-h-screen flex items-center justify-center bg-[#FAF8F4] px-3 sm:px-4 py-4 sm:py-8"
    >
      {/* Background */}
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
        onStarClick={() => {
          // Decorative interaction only.
        }}
      />

      {/* Main Card */}
      <div className="relative z-10 w-full max-w-4xl mx-auto">
        <div className="relative rounded-2xl sm:rounded-[28px] bg-white/90 backdrop-blur-xl border border-[var(--navy)]/[0.06] shadow-[0_20px_60px_-15px_rgba(6,16,30,0.15)] overflow-hidden">
          {/* Ambient Glow */}
          <div className="pointer-events-none absolute inset-x-0 -top-10 flex justify-center">
            <div className="w-40 sm:w-60 h-40 sm:h-60 rounded-full bg-[radial-gradient(circle,_rgba(249,199,68,0.25)_0%,_rgba(249,199,68,0)_70%)] blur-2xl" />
          </div>

          <div className="relative grid grid-cols-1 lg:grid-cols-5">
            {/* =====================================================
                LEFT PANEL
            ===================================================== */}
            <div className="hidden lg:flex lg:col-span-2 relative overflow-hidden bg-gradient-to-br from-[#0F2038] via-[#06101E] to-[#030810] p-8 lg:p-10 flex-col justify-between min-h-[400px] lg:min-h-[600px]">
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

              <div className="absolute -right-20 -top-20 w-96 h-96 bg-[#F9C744]/5 rounded-full blur-3xl" />
              <div className="absolute -left-20 -bottom-20 w-80 h-80 bg-[#F9C744]/5 rounded-full blur-3xl" />

              {/* Floating Dots */}
              <div className="absolute inset-0 opacity-10">
                {[...Array(15)].map((_, i) => (
                  <div
                    key={i}
                    className="absolute w-1.5 h-1.5 bg-[#F9C744] rounded-full"
                    style={{
                      top: `${(i * 37 + 11) % 101}%`,
                      left: `${(i * 53 + 24) % 101}%`,
                      animation: `pulse 3s ease-in-out ${(((i * 69 + 37) % 101) / 101) * 3}s infinite`,
                    }}
                  />
                ))}
              </div>

              <style jsx>{`
                @keyframes pulse {
                  0%,
                  100% {
                    opacity: 0.2;
                    transform: scale(1);
                  }
                  50% {
                    opacity: 0.8;
                    transform: scale(1.5);
                  }
                }
              `}</style>

              {/* Header */}
              <div className="relative z-10">
                <div className="flex items-center gap-3">
                  <div className="bg-white/10 backdrop-blur-sm p-2.5 rounded-xl border border-white/10">
                    <Logo width={32} height={32} showText={false} />
                  </div>

                  <span className="text-white/40 text-[10px] tracking-[0.2em] font-light uppercase">
                    IndieKonnect
                  </span>
                </div>
              </div>

              {/* Main Content */}
              <div className="relative z-10 py-6">
                <div className="space-y-6">
                  <div className="w-12 h-1 bg-gradient-to-r from-[#F9C744] to-[#E6B33D] rounded-full" />

                  <h2 className="text-white text-2xl lg:text-3xl font-bold leading-tight">
                    Welcome to
                    <br />
                    <span className="text-[#F9C744]">IndiKonnect</span>
                  </h2>

                  <p className="text-[#8291A6] text-sm leading-relaxed">
                    Create your customer account to start ordering, track
                    deliveries, and manage your purchases seamlessly.
                  </p>

                  <div className="space-y-2.5">
                    {features.map((feature, index) => (
                      <div
                        key={index}
                        className="flex items-center gap-3 text-xs text-[#5C6B80] group cursor-default"
                      >
                        <div className="w-6 h-6 rounded-lg bg-[#F9C744]/10 flex items-center justify-center flex-shrink-0 group-hover:bg-[#F9C744]/20 transition-colors duration-300">
                          <feature.icon className="w-3.5 h-3.5 text-[#F9C744]" />
                        </div>

                        <span className="group-hover:text-white/80 transition-colors duration-300">
                          {feature.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Footer Stats */}
              <div className="relative z-10 grid grid-cols-3 gap-4 text-xs border-t border-white/5 pt-4">
                <div>
                  <p className="text-white font-semibold text-lg">10K+</p>
                  <p className="text-[#5C6B80] text-[10px]">Happy Customers</p>
                </div>

                <div className="border-l border-white/5 pl-4">
                  <p className="text-white font-semibold text-lg">98%</p>
                  <p className="text-[#5C6B80] text-[10px]">Satisfaction</p>
                </div>

                <div className="border-l border-white/5 pl-4">
                  <p className="text-white font-semibold text-lg">4.9★</p>
                  <p className="text-[#5C6B80] text-[10px]">User Rating</p>
                </div>
              </div>
            </div>

            {/* =====================================================
                RIGHT PANEL - REGISTRATION FORM
            ===================================================== */}
            <div className="lg:col-span-3 p-5 sm:p-6 md:p-8 lg:p-10 flex flex-col justify-center">
              {/* Mobile Back Button */}
              <button
                type="button"
                onClick={handleBack}
                className="lg:hidden flex items-center gap-2 text-gray-500 hover:text-[var(--gold-deep)] transition-colors duration-200 mb-4 group"
              >
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                <span className="text-sm font-medium">Back to Login</span>
              </button>

              {/* Mobile Header */}
              <div className="lg:hidden text-center mb-6">
                <div className="flex justify-center mb-3">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[var(--gold)] via-[var(--gold-dark)] to-[var(--gold-deep)] flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(249,199,68,0.55)]">
                    <Users className="w-7 h-7 text-[var(--navy)]" />
                  </div>
                </div>

                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--navy)]">
                  Customer Registration
                </h2>

                <p className="text-gray-500 text-xs sm:text-sm font-medium mt-1">
                  Create your customer account
                </p>
              </div>

              {/* Desktop Header */}
              <div className="hidden lg:block mb-6 lg:mb-8">
                <div className="flex items-center gap-3 mb-1">
                  <button
                    type="button"
                    onClick={handleBack}
                    className="flex items-center gap-2 text-gray-400 hover:text-[var(--gold-deep)] transition-colors duration-200 group"
                  >
                    <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                    <span className="text-sm font-medium">Back to Login</span>
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[var(--gold)] via-[var(--gold-dark)] to-[var(--gold-deep)] flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(249,199,68,0.55)] flex-shrink-0">
                    <Users className="w-5 h-5 text-[var(--navy)]" />
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-2xl font-bold tracking-tight text-[var(--navy)]">
                        Create Customer Account
                      </h2>

                      <span className="text-[10px] font-semibold text-[var(--gold-deep)] bg-[#FFFBEF] px-2 py-0.5 rounded-full border border-[var(--gold)]/30 hidden sm:inline-block">
                        Customer
                      </span>
                    </div>

                    <p className="text-gray-500 text-sm font-medium">
                      Fill in your details to start shopping
                    </p>
                  </div>
                </div>
              </div>

              {/* Error Message */}
              {formError && (
                <div className="mb-4 bg-red-50/80 backdrop-blur-sm p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-red-200 text-xs sm:text-sm text-red-700 flex items-start gap-2 sm:gap-3 font-medium">
                  <span className="text-base sm:text-lg flex-shrink-0">❌</span>

                  <span role="alert" className="break-words">
                    {formError}
                  </span>
                </div>
              )}

              {/* Success Message */}
              {successMessage && (
                <div className="mb-4 bg-green-50/80 backdrop-blur-sm p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-green-200 text-xs sm:text-sm text-green-700 flex items-start gap-2 sm:gap-3 font-medium">
                  <CheckCircle className="w-5 h-5 sm:w-6 sm:h-6 flex-shrink-0 text-green-600" />

                  <span className="break-words">{successMessage}</span>
                </div>
              )}

              {/* =====================================================
                  FORM
              ===================================================== */}
              <ChristmasGreeting compact />
              <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
                {/* Full Name */}
                <div>
                  <Input
                    label="Full Name"
                    name="full_name"
                    value={formData.full_name}
                    onChange={handleChange}
                    error={errors.full_name}
                    placeholder="Enter your full name"
                    required
                    className="w-full h-12 sm:h-14 px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200"
                  />
                </div>

                {/* Email */}
                <div>
                  <Input
                    label="Email Address"
                    name="email"
                    type="email"
                    value={formData.email}
                    onChange={handleChange}
                    error={errors.email}
                    placeholder="Enter your email address"
                    required
                    className="w-full h-12 sm:h-14 px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200"
                  />
                </div>

                {/* Phone */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-gray-700">
                    Phone Number <span className="text-red-500">*</span>
                  </label>

                  <PhoneInput
                    value={formData.phone}
                    onChange={handlePhoneChange}
                    error={errors.phone}
                    placeholder="Enter your phone number"
                    disabled={isPhoneVerified}
                    className="w-full h-12 sm:h-14 px-4 text-black rounded-xl border-gray-200 focus:border-[var(--gold)] focus:ring-2 focus:ring-[var(--gold)]/20 transition-all duration-200"
                  />

                  {isPhoneVerified && verifiedPhone && (
                    <p className="text-xs text-green-600 mt-1 flex items-center gap-1.5">
                      <CheckCircle className="w-3.5 h-3.5" />
                      Phone number is verified and cannot be changed
                    </p>
                  )}
                </div>

                {/* Country */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-gray-700">
                    Country <span className="text-red-500">*</span>
                  </label>

                  <select
                    name="country"
                    value={formData.country}
                    onChange={handleChange}
                    className={`w-full h-12 sm:h-14 px-4 rounded-xl border ${
                      errors.country ? "border-red-500" : "border-gray-200"
                    } focus:outline-none focus:ring-2 focus:ring-[var(--gold)] focus:border-transparent bg-white transition-all text-sm appearance-none text-black`}
                    style={{
                      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%236B7280'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`,
                      backgroundRepeat: "no-repeat",
                      backgroundPosition: "right 1rem center",
                      backgroundSize: "1.5rem 1.5rem",
                      paddingRight: "2.5rem",
                    }}
                  >
                    <option value="India">🇮🇳 India</option>
                    <option value="United States">🇺🇸 United States</option>
                    <option value="United Kingdom">🇬🇧 United Kingdom</option>
                    <option value="Canada">🇨🇦 Canada</option>
                    <option value="Australia">🇦🇺 Australia</option>
                    <option value="Germany">🇩🇪 Germany</option>
                    <option value="France">🇫🇷 France</option>
                    <option value="UAE">🇦🇪 UAE</option>
                    <option value="Singapore">🇸🇬 Singapore</option>
                    <option value="Other">🌍 Other</option>
                  </select>

                  {errors.country && (
                    <p className="text-xs text-red-500 mt-1">
                      {errors.country}
                    </p>
                  )}
                </div>

                {/* =====================================================
                    TERMS & CONDITIONS
                ===================================================== */}
                <div className="space-y-1.5 pt-2">
                  <label className="flex items-start gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      name="terms_condition"
                      checked={formData.terms_condition}
                      onChange={handleChange}
                      className="mt-1 w-4 h-4 rounded border-gray-300 text-[var(--gold)] focus:ring-[var(--gold)] focus:ring-offset-0 transition-all flex-shrink-0 cursor-pointer"
                    />

                    <span className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                      I agree to the {/* Dynamic Terms Popup */}
                      <button
                        type="button"
                        onClick={() => openPolicy("terms-of-use")}
                        className="text-[var(--gold-deep)] hover:underline font-semibold transition-colors"
                      >
                        Terms of Service
                      </button>{" "}
                      and {/* Dynamic Privacy Popup */}
                      <button
                        type="button"
                        onClick={() => openPolicy("privacy-policy")}
                        className="text-[var(--gold-deep)] hover:underline font-semibold transition-colors"
                      >
                        Privacy Policy
                      </button>
                    </span>
                  </label>

                  {errors.terms_condition && (
                    <p className="text-xs text-red-500 mt-1">
                      {errors.terms_condition}
                    </p>
                  )}
                </div>

                {/* =====================================================
                    SUBMIT BUTTON
                ===================================================== */}
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    Boolean(successMessage) ||
                    !isPhoneVerified ||
                    !formData.terms_condition ||
                    !tempToken
                  }
                  className="w-full bg-[var(--gold)] hover:bg-[var(--gold-dark)] text-[var(--navy)] font-semibold h-12 sm:h-14 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all duration-200 shadow-[0_8px_20px_-6px_rgba(249,199,68,0.5)] hover:shadow-[0_12px_28px_-8px_rgba(249,199,68,0.6)] active:scale-[0.98] text-sm sm:text-base"
                >
                  {isSubmitting ? (
                    <>
                      <svg
                        className="animate-spin h-4 w-4 sm:h-5 sm:w-5"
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
                      Creating Account...
                    </>
                  ) : (
                    <>
                      {!tempToken
                        ? "Session Expired"
                        : "Create Customer Account"}

                      {tempToken && <ArrowRight className="w-4 h-4" />}
                    </>
                  )}
                </button>

                {/* Already Have Account */}
                <div className="text-center pt-2">
                  <p className="text-xs sm:text-sm text-gray-500 font-medium">
                    Already have an account?{" "}
                    <Link
                      href={ROUTES.auth.customer.login}
                      className="text-[var(--gold-deep)] font-semibold hover:underline transition-colors"
                    >
                      Sign in
                    </Link>
                  </p>
                </div>

                {/* Security Badge */}
                <div className="flex items-center justify-center gap-2 pt-1">
                  <Shield className="w-3.5 h-3.5 text-gray-400" />

                  <p className="text-[10px] sm:text-xs text-gray-400 font-medium">
                    Secure · Your data is protected
                  </p>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================
          DYNAMIC POLICY MODAL
      ===================================================== */}
      <PolicyModal
        open={!!activePolicy}
        onClose={closePolicy}
        policySlug={activePolicy}
        page={activePolicyPage}
        isLoading={isContentsLoading}
        isError={isContentsError}
      />
    </div>
  );
};

export default CustomerRegistrationForm;
