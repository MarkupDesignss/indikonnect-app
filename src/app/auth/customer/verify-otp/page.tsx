import LegacyRouteRedirect from "@/app/_routing/LegacyRouteRedirect";

export default function Page() {
  return <LegacyRouteRedirect from="/auth/customer/verify-otp" to="/verify-otp" />;
}
