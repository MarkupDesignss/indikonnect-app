"use client";

import React, { useRef } from "react";
import { LogIn, UserPlus } from "lucide-react";
import { clearRegistrationToken } from "@/lib/redux/api/distributor/distributorauthApis";

interface ProgressStepsProps {
  steps: { title: string }[];
  currentStep: number;
  onStepClick: (index: number) => void;
  completedThrough?: number;
  unlockedStep?: number;
  disabled?: boolean;
}

const LOGIN_URL =
  "https://distributor.testing.indiekonnect.com/distributor/login/";

export const ProgressSteps: React.FC<ProgressStepsProps> = ({
  steps,
  currentStep,
  onStepClick,
  completedThrough = currentStep - 1,
  unlockedStep = currentStep,
  disabled = false,
}) => {
  const redirecting = useRef(false);

  // Clear complete browser registration session
  const clearBrowserSession = () => {
    try {
      clearRegistrationToken();
    } catch (error) {
      console.error("Token cleanup failed:", error);
    }

    try {
      window.localStorage.clear();
    } catch (error) {
      console.error("Local storage cleanup failed:", error);
    }

    try {
      window.sessionStorage.clear();
    } catch (error) {
      console.error("Session storage cleanup failed:", error);
    }
  };

  // Login
  const handleLogin = () => {
    if (redirecting.current) return;

    redirecting.current = true;

    clearBrowserSession();

    window.location.replace(LOGIN_URL);
  };

  // New Registration
  const handleNewRegistration = () => {
    if (redirecting.current) return;

    const confirmed = window.confirm(
      "Start a new registration? Your current browser session will be cleared. Saved application details will remain on the server."
    );

    if (!confirmed) return;

    redirecting.current = true;

    clearBrowserSession();

    // Reload registration page without old query parameters
    window.location.replace(
      window.location.origin + window.location.pathname
    );
  };

  return (
    <nav
      aria-label="Registration steps"
      className="w-full rounded-xl border border-gray-200 bg-white px-2 py-4 sm:px-4"
    >
      {/* Login & New Registration Buttons */}
      <div className="mb-5 flex flex-wrap items-center justify-end gap-2 border-b border-gray-100 pb-3">

        {/* New Registration */}
        <button
          type="button"
          onClick={handleNewRegistration}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-[#06101E] shadow-sm transition-all duration-200 hover:border-[#E6B33D] hover:bg-[#FFF9E8] active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C9922A]"
        >
          <UserPlus
            className="h-3.5 w-3.5"
            aria-hidden="true"
          />
          New Registration
        </button>

        {/* Login */}
        <button
          type="button"
          onClick={handleLogin}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E6B33D] bg-[#F9C744] px-3 py-2 text-xs font-semibold text-[#06101E] shadow-sm transition-all duration-200 hover:bg-[#E6B33D] active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C9922A]"
        >
          <LogIn
            className="h-3.5 w-3.5"
            aria-hidden="true"
          />
          Login
        </button>

      </div>

      {/* Registration Progress Steps */}
      <ol
        className="grid w-full"
        style={{
          gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`,
        }}
      >
        {steps.map((step, index) => {
          const completed = index <= completedThrough;
          const active = index === currentStep;

          const clickable =
            !disabled &&
            index <= unlockedStep &&
            !active;

          return (
            <li
              key={index}
              className="relative min-w-0"
            >
              {index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-1/2 top-4 h-0.5 w-full sm:top-5 ${completed
                    ? "bg-[#E6B33D]"
                    : "bg-gray-200"
                    }`}
                />
              )}

              <button
                type="button"
                disabled={!clickable}
                onClick={() => onStepClick(index)}
                aria-current={active ? "step" : undefined}
                aria-label={`Step ${index + 1}: ${step.title}${active
                  ? ", current"
                  : completed
                    ? disabled
                      ? ", previously saved"
                      : ", completed"
                    : ""
                  }${disabled
                    ? ", session verification required"
                    : ""
                  }`}
                className={`relative z-10 flex w-full flex-col items-center gap-2 px-0.5 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9922A] ${clickable
                  ? "cursor-pointer"
                  : "cursor-default"
                  }`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold sm:h-10 sm:w-10 sm:text-sm ${active
                    ? "bg-[#F9C744] text-[#06101E] ring-2 ring-[#F9C744]/50 ring-offset-2"
                    : completed
                      ? "bg-[#F9C744] text-[#06101E]"
                      : "border-2 border-gray-200 bg-gray-100 text-[#374151]"
                    }`}
                >
                  {completed && !active
                    ? <CheckIcon />
                    : index + 1}
                </span>

                <span
                  className={`max-w-full break-words text-[10px] leading-tight sm:text-xs ${active
                    ? "font-bold text-[#06101E]"
                    : completed
                      ? "font-medium text-[#06101E]"
                      : "font-medium text-[#374151]"
                    }`}
                >
                  {step.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

const CheckIcon = () => (
  <svg
    aria-hidden="true"
    className="h-4 w-4 sm:h-5 sm:w-5"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2.5}
      d="M5 13l4 4L19 7"
    />
  </svg>
);

export default ProgressSteps;