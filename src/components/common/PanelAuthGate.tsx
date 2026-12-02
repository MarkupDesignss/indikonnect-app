"use client";

import { useEffect, type ReactNode } from "react";
import { getLoginUrl } from "@/lib/constants/routes";
import { getAppType, type AppType } from "@/lib/appConfig";

export default function PanelAuthGate({ panel, children }: { panel: AppType; children: ReactNode }) {
  const matches = getAppType() === panel;
  useEffect(() => {
    if (!matches) {
      // Never transfer session tokens or OTP state to another origin.
      window.location.replace(getLoginUrl(panel));
    }
  }, [matches, panel]);
  if (matches) return children;
  return <main className="p-8 text-center"><a href={getLoginUrl(panel)}>Continue to {panel} login</a></main>;
}
