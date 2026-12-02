import LegacyRouteRedirect from "@/app/_routing/LegacyRouteRedirect";

export default function Page() {
  return <LegacyRouteRedirect from="/distributor/profile/pending-cv-breakdown" to="/distributor/pending-cv" />;
}
