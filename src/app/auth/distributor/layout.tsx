import type { ReactNode } from "react";
import PanelAuthGate from "@/components/common/PanelAuthGate";

export default function Layout({ children }: { children: ReactNode }) {
  return <PanelAuthGate panel="distributor">{children}</PanelAuthGate>;
}
