// components/distributor/registration/DistributorRegistrationFlow.tsx

"use client";

import React, { useState } from "react";
import { useDispatch } from "react-redux";
import { useDistributorCheckStatusMutation } from "@/lib/redux/api/distributor/distributorauthApis";
import { distributorAuthApi, clearRegistrationToken } from "@/lib/redux/api/distributor/distributorauthApis";

import { DistributorFormData, Step } from "@/features/distributor/registration/types/index";
import { RegistrationLayout } from "@/features/distributor/registration/components/steps/RegistrationLayout";
import { ProgressSteps } from "@/features/distributor/registration/components/ProgressSteps";
import { EmailCheckScreen } from "@/features/distributor/registration/components/steps/MobileCheckScreen";
import { IdentityStep } from "@/features/distributor/registration/components/steps/IdentityStep";
import { SponsorStep } from "@/features/distributor/registration/components/steps/SponsorStep";
import { AadhaarStep } from "@/features/distributor/registration/components/steps/AadhaarStep";
import { PANStep } from "@/features/distributor/registration/components/steps/PANStep";
import { BankStep } from "@/features/distributor/registration/components/steps/BankStep";
import { LocationStep } from "@/features/distributor/registration/components/steps/LocationStep";
import { ReviewStep } from "@/features/distributor/registration/components/steps/ReviewStep";
import { AlertTriangle, X, RefreshCw, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/common/Button";
import { readCaughtMessage } from "@/lib/utils/readCaughtMessage";


const steps: Step[] = [
  { title: "Identity", component: IdentityStep },
  { title: "Sponsor", component: SponsorStep },
  { title: "DigiLocker", component: AadhaarStep },
  { title: "PAN", component: PANStep },
  { title: "Bank", component: BankStep },
  { title: "Location", component: LocationStep },
  { title: "Review", component: ReviewStep },
];

export const DistributorRegistrationFlow: React.FC = () => {
  const dispatch = useDispatch();
  const [currentStep, setCurrentStep] = useState(-1);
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

  // ✅ NEW: checkResponse state — EmailCheckScreen ko pass karne ke liye
  const [checkResponse, setCheckResponse] = useState<any>(null);

  const [checkStatus] = useDistributorCheckStatusMutation();

  const [formData, setFormData] = useState<DistributorFormData>({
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

  const [errors, setErrors] = useState<Record<string, string>>({});

  const totalSteps = steps.length;

  // ========== RESET DISTRIBUTOR API ==========
  const resetDistributorAPI = () => {
    try {
      dispatch(distributorAuthApi.util.resetApiState());
      dispatch(
        distributorAuthApi.util.invalidateTags([
          "DistributorCheckStatus",
          "DistributorStepData",
          "User",
          "Auth",
          "Registration",
          "DistributorPersonal",
          "DistributorSponsor",
          "DistributorAadhaar",
          "DistributorPAN",
          "DistributorBank",
          "DistributorLocation",
          "DistributorSubmit",
        ]),
      );
      console.log("✅ Distributor API reset successfully");
    } catch (error) {
      console.error("Error resetting distributor API:", error);
    }
  };

  // ========== COMPLETE CLEAR STATE ==========
  const clearAllState = (resetAPI: boolean = true) => {
    setFormData({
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

    setErrors({});
    setStatusMessage("");
    setStatusType("info");
    setEmailError("");
    setFormError(null);
    setSuccessMessage(null);
    setEmail("");
    setCheckResponse(null); // ✅ NEW

    const itemsToClear = [
      "verified_phone",
      "phone_verified",
      "distributor_mobile",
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
      "distributor_verified_phone",
      "distributor_phone_verified",
      "distributor_verified_email",
      "distributor_email_verified",
      "distributor_temp_token",
      "distributor_step_data",
      "distributor_step_completed",
      "distributor_fresh_registration",
      "distributor_user_data",
      "registration_step",
      "registration_data",
      "registration_completed",
      
      "otp_timer",
      "otp_attempts",
      "otp_resend_timer",
    ];

    itemsToClear.forEach((key) => {
      if (localStorage.getItem(key) !== null) {
        localStorage.removeItem(key);
      }
    });

    clearRegistrationToken();

    if (resetAPI) {
      resetDistributorAPI();
    }

    setCurrentStep(-1);
    console.log("✅ All state cleared successfully");
  };

  // ========== HANDLE NEW REGISTRATION ==========
  const handleNewRegistration = () => {
    setIsResetting(true);
    clearAllState(true);
    setShowNewRegistrationModal(false);

    setTimeout(() => {
      setIsResetting(false);
      setStatusType("success");
      setTimeout(() => {
        setStatusMessage("");
        setStatusType("info");
      }, 3000);
    }, 500);
  };

  // ========== GO BACK TO EMAIL CHECK ==========
  const handleBackToEmailCheck = () => {
    clearAllState(true);
    setCurrentStep(-1);
  };

  // ========== ✅ FIXED: Email Check Handler ==========
  const handleCheckStatus = async (emailAddress: string) => {
    if (!emailAddress || !emailAddress.trim()) {
      setEmailError("Please enter your email address");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailAddress)) {
      setEmailError("Please enter a valid email address");
      return;
    }

    setEmailError("");
    setIsLoading(true);
    setStatusMessage("");

    try {
      const result = await checkStatus({ email: emailAddress }).unwrap();


      if (result.status || result.success) {
        localStorage.setItem(
          "distributor_check_status",
          JSON.stringify(result),
        );
        localStorage.setItem("distributor_email", emailAddress);
        clearRegistrationToken();

        setFormData((prev) => ({
          ...prev,
          email: emailAddress,
          email_verified: false,
          mobile_verified: false,
        }));

        setEmail(emailAddress);

        // 🚫🚫🚫 CRITICAL FIX — is_registered === true par NO JUMP 🚫🚫🚫
        const isFullyRegistered =
          result.is_registered === true && result.exists === true;

        if (isFullyRegistered) {
          console.log(
            "⛔ is_registered = true → NO step jump. Modal will show.",
          );

          // ✅ checkResponse set karo — EmailCheckScreen modal khol dega
          setCheckResponse(result);

          // ✅ Status message set karo (modal ke peeche bhi dikhega)
          setStatusMessage(
            result.message || "Distributor already registered.",
          );
          setStatusType("success");

          setIsLoading(false);
          return; // ←←← YE RETURN JUMP ROKEGA
        }

        // Public check-status is not authentication. Always verify both contacts first.
        setCheckResponse(result);
        setCurrentStep(0);
        setStatusMessage("Verify your email and mobile to continue.");
        setStatusType("info");
      } else {
        setStatusMessage(`❌ ${result.message || "Failed to check status"}`);
        setStatusType("error");
      }
    } catch (error: unknown) {
      console.error("❌ Error checking status:", error);
      setStatusMessage(
        `❌ ${readCaughtMessage(error, "data", "message") || "Failed to check status. Please try again."}`,
      );
      setStatusType("error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearStatus = () => {
    setStatusMessage("");
    setStatusType("info");
    setEmailError("");
    setCheckResponse(null); // ✅ NEW
  };

  // Child steps call onNext only after their own successful backend operation.
  const handleNext = () => {
    if (currentStep === 0) setFormData(prev => ({ ...prev, password: "", confirm_password: "" }));
    setCurrentStep((prev) => prev === currentStep ? (prev === 2 || prev === 3 ? 4 : Math.min(prev + 1, 6)) : prev);
    setFormError(null);
  };
  const handleResume = (step: number) => {
    // IdentityStep calls this only after BOTH OTPs and authenticated step-data.
    if (currentStep === 0 && (step === 1 || step === 2)) setCurrentStep(step);
  };
  const handleBack = () => {
    setCurrentStep((prev) => prev === 4 ? 2 : Math.max(0, prev - 1));
    setFormError(null);
  };
  const handleStepClick = (index: number) => {
    if (index < 0 || index > currentStep) return;
    setCurrentStep(index === 3 ? 2 : index);
    setFormError(null);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;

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
  const handleSubmit = () => { setSuccessMessage("Application submitted. Await admin approval."); };

  const showEmailCheck = currentStep === -1;
  const StepComponent = !showEmailCheck ? steps[currentStep]?.component : null;

  return (
    <RegistrationLayout showHeader={showEmailCheck}>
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
            checkResponse={checkResponse}  // ✅ NEW — modal trigger karne ke liye
          />
        </div>
      ) : (
        <>
          <div className="mb-4">
            <ProgressSteps
              steps={steps}
              currentStep={currentStep}
              onStepClick={handleStepClick}
            />
          </div>

          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <span className="text-xs text-gray-400 font-medium">
                Step {currentStep + 1} of {totalSteps}
              </span>
              <div className="flex items-center gap-2">
                <div className="w-20 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#F9C744] to-[#E6B33D] rounded-full transition-all duration-500"
                    style={{
                      width: `${((currentStep + 1) / totalSteps) * 100}%`,
                    }}
                  />
                </div>
                <span className="text-xs text-[#F9C744] font-medium">
                  {Math.round(((currentStep + 1) / totalSteps) * 100)}%
                </span>
              </div>
              <span className="text-xs text-[#F9C744] font-medium">
                {Math.round(((currentStep + 1) / totalSteps) * 100)}%
              </span>
            </div>

            {formError && <ErrorMessage message={formError} />}
            {successMessage && <SuccessMessage message={successMessage} />}

            {StepComponent && (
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
              />
            )}
          </div>
        </>
      )}

      {/* New Registration Confirmation Modal */}
      {showNewRegistrationModal && (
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
              This will clear all your current progress and data. You&apos;ll start
              fresh from the beginning.
            </p>

            <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6">
              <div className="flex items-start gap-3">
                <Trash2 className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-red-700">
                    This action cannot be undone
                  </p>
                  <p className="text-xs text-red-600 mt-1">
                    All your entered information, verification status, and
                    progress will be permanently cleared.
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
      )}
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