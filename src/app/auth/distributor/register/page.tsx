import LegacyRouteRedirect from "@/app/_routing/LegacyRouteRedirect";

export default function Page() {
  return <LegacyRouteRedirect from="/auth/distributor/register" to="/distributor/register" />;
}
