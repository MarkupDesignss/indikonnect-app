import { Suspense } from "react";
import VerifyOTPContent from "./VerifyOTPContent";

export const metadata = {
  title: "Verify OTP - IndieKonnect",
  description: "Verify your phone number with OTP",
};

export default function VerifyOTPPage() {
  return <Suspense fallback={<p>Loading…</p>}><VerifyOTPContent /></Suspense>;
}
