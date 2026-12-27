import type { Metadata } from "next";
import "@/app/tokens.css";
import "@/app/global.css";
import "@/app/newyear.css";
import { HAPPY_NEW_YEAR, NY_TEXT } from "@/config/newyear.config";
import { NewYearDecor } from "@/components/seasonal/NewYearDecor";

import { ReduxProvider } from "@/lib/providers/ReduxProvider";
import { Toast } from "@/components/ui/Toast";
import ScrollToTop from "@/components/common/ScrollToTop";
import ReKycGate from "@/components/rekyc/ReKycGate";

export const metadata: Metadata = {
  title: HAPPY_NEW_YEAR ? NY_TEXT.siteTitle : "IndieKonnect",
  description: "One Nation, One Network, Endless Possibilities",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-ik-season={HAPPY_NEW_YEAR ? "newyear" : undefined}>
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Jost:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
        {HAPPY_NEW_YEAR && (
          <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;1,500&family=Great+Vibes&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
        )}
      </head>

      <body className="min-h-screen w-full antialiased">
        <ReduxProvider>
          {/* Route scroll reset + scroll-progress back-to-top button */}
          <ScrollToTop />

          <ReKycGate>{children}</ReKycGate>

          <Toast />
          <NewYearDecor />
        </ReduxProvider>
      </body>
    </html>
  );
}
