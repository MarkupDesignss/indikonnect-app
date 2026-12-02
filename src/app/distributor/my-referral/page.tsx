import LegacyRouteRedirect from "@/app/_routing/LegacyRouteRedirect";

export default function Page() {
  return <LegacyRouteRedirect from="/distributor/my-referral" to="/distributor/referrals" />;
}
