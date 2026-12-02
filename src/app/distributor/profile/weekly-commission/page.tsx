import LegacyRouteRedirect from "@/app/_routing/LegacyRouteRedirect";

export default function Page() {
  return <LegacyRouteRedirect from="/distributor/profile/weekly-commission" to="/distributor/weekly-commission" />;
}
