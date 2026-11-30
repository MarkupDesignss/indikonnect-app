"use client";

import { useEffect, type ReactNode } from "react";
import { getAppType, getCustomerDomain, getDistributorDomain, type AppType } from "@/lib/appConfig";

export default function PanelAuthGate({ panel, children }: { panel: AppType; children: ReactNode }) {
  const matches = getAppType() === panel;
  useEffect(() => {
    if (!matches) {
      const origin = panel === "customer" ? getCustomerDomain() : getDistributorDomain();
      // Never transfer session tokens or OTP state to another origin.
      window.location.replace(`${origin}/auth/${panel}/login/`);
    }
  }, [matches, panel]);
  if (matches) return children;
  const origin = panel === "customer" ? getCustomerDomain() : getDistributorDomain();
  return <main className="p-8 text-center"><a href={`${origin}/auth/${panel}/login/`}>Continue to {panel} login</a></main>;
}
