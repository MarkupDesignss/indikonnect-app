import { Suspense } from "react";
import NewYearRibbon from "@/components/seasonal/NewYearRibbon";
import Myorder from "@/features/orders/screens/page";

export default function Page() {
  return (
    <>
      <NewYearRibbon />
      <Suspense fallback={<div>Loading orders...</div>}>
        <Myorder />
      </Suspense>
    </>
  );
}