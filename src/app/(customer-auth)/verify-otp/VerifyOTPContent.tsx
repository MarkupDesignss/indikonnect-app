"use client";

import { useSearchParams } from "next/navigation";
import CustomerOTPVerification from "@/features/auth/components/Login/CustomerOTPVerification";

export default function VerifyOTPContent() {
  const phone = useSearchParams().get("phone") || "";
  return <CustomerOTPVerification phoneNumber={phone} />;
}
