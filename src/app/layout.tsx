import type { Metadata } from "next";
import "@/app/tokens.css";
import "@/app/global.css";
import "@/app/christmas.css";
import "@/app/christmas-palette.css";
import "@/app/christmas-fx.css";
import { CHRISTMAS_MODE } from "@/config/christmas.config";
import { ChristmasDecor } from "@/components/seasonal/ChristmasDecor";

import { ReduxProvider } from "@/lib/providers/ReduxProvider";
import { Toast } from "@/components/ui/Toast";
import ScrollToTop from "@/components/common/ScrollToTop";
import ReKycGate from "@/components/rekyc/ReKycGate";

export const metadata: Metadata = {
  title: CHRISTMAS_MODE ? "🎄 IndieKonnect · Merry Christmas" : "IndieKonnect",
  description: "One Nation, One Network, Endless Possibilities",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-ik-season={CHRISTMAS_MODE ? "christmas" : undefined}>
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Jost:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>

      <body className="min-h-screen w-full antialiased">
        <ReduxProvider>
          {/* Route scroll reset + scroll-progress back-to-top button */}
          <ScrollToTop />

          <ReKycGate>{children}</ReKycGate>

          <Toast />
          <ChristmasDecor />
        </ReduxProvider>
      </body>
    </html>
  );
}
