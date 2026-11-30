import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig = (phase: string): NextConfig => {
  const panel = process.env.NEXT_PUBLIC_APP_PANEL || "customer";

  if (panel !== "customer" && panel !== "distributor") {
    throw new Error(`Invalid NEXT_PUBLIC_APP_PANEL: ${panel}`);
  }

  const isDevelopment = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    // Both production sites are hosted at the root of their own domain.
    output: "export",
    basePath: "",
    trailingSlash: true,

    // Static hosting has no Next.js image optimization server.
    images: { unoptimized: true },

    // Keep each panel's output separate.
    distDir: isDevelopment ? `.next-${panel}` : `out-${panel}`,

    // Strict by default; explicit emergency workflow override only.
    typescript: {
      ignoreBuildErrors: process.env.ALLOW_QUALITY_BYPASS === "true",
    },

    allowedDevOrigins: [
      "customer.indiekonnect.test",
      "distributor.indiekonnect.test",
    ],

    turbopack: { root: __dirname },
  };
};

export default nextConfig;
