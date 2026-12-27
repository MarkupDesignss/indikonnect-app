"use client";

import { NewYearGreeting } from "@/components/seasonal/NewYearDecor";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  useLazyGetHdfcPaymentStatusQuery,
  useLazyGetConfirmedOrderQuery,
  type HdfcApiResult,
} from "@/lib/redux/api/checkoutApi";
import {
  unwrapHdfc,
  clearHdfcCheckoutKey,
  getPendingHdfcReference,
} from "@/features/checkout/screens/CheckoutPage.parts/support";

const MAX_CHECKS = 12;
const INTERVAL = 5000;
const HDFC = new Set(["hdfc", "hdfc_ie", "hdfc_sg", "hdfc-ie", "hdfc-sg"]);
const DECLINED = new Set([
  "AUTHORIZATION_FAILED",
  "AUTHENTICATION_FAILED",
  "JUSPAY_DECLINED",
  "USER_DROPPED",
]);
type State =
  | "checking"
  | "pending"
  | "paid"
  | "paid_review"
  | "failed"
  | "cancelled"
  | "missing";

const copy = {
  checking: {
    title: "Verifying your payment",
    text: "Please keep this page open while we verify your payment with HDFC Bank.",
    Icon: Loader2,
    color: "bg-green-50 text-[#16845B]",
  },
  pending: {
    title: "Payment verification pending",
    text: "Your payment has not been confirmed yet. If money was deducted, please do not pay again.",
    Icon: Clock3,
    color: "bg-amber-50 text-amber-700",
  },
  paid: {
    title: "Payment successful!",
    text: "Your payment has been verified. We are preparing your order confirmation.",
    Icon: CheckCircle2,
    color: "bg-green-50 text-[#16845B]",
  },
  paid_review: {
    title: "Payment received — under review",
    text: "Your payment requires additional review. Please do not make another payment.",
    Icon: ShieldCheck,
    color: "bg-amber-50 text-amber-700",
  },
  failed: {
    title: "Payment not completed",
    text: "Your last payment attempt was unsuccessful. Continue only if verified payment options are available.",
    Icon: XCircle,
    color: "bg-red-50 text-red-600",
  },
  cancelled: {
    title: "Payment session closed",
    text: "This payment session has been closed. Check the verified options before continuing.",
    Icon: XCircle,
    color: "bg-gray-100 text-gray-600",
  },
  missing: {
    title: "Unable to identify payment",
    text: "No valid HDFC order ID was received. Check your existing order or contact support before paying again.",
    Icon: AlertTriangle,
    color: "bg-amber-50 text-amber-700",
  },
} as const;

function Loading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7FAF8]">
      <Loader2 className="h-8 w-8 animate-spin text-[#16845B]" />
    </main>
  );
}

function ResultContent() {
  const params = useSearchParams();
  const gateway = (params.get("gateway") || "").trim().toLowerCase();
  const rawId = params.get("order_id") || "";
  const id = /^\d+$/.test(rawId) ? Number(rawId) : 0;
  const valid = HDFC.has(gateway) && Number.isSafeInteger(id) && id > 0;
  // Browser query parameters are locators, never proof of payment.
  const ref = (params.get("order_reference") || "").trim().slice(0, 128);
  return (
    <VerifyResult
      key={`${gateway}:${id}:${ref}`}
      orderId={id}
      valid={valid}
      reference={ref}
    />
  );
}

function VerifyResult({
  orderId,
  valid,
  reference,
}: {
  orderId: number;
  valid: boolean;
  reference: string;
}) {
  const router = useRouter();
  const [checkStatus] = useLazyGetHdfcPaymentStatusQuery();
  const [getConfirmation] = useLazyGetConfirmedOrderQuery();
  const [state, setState] = useState<State>(valid ? "checking" : "missing");
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<HdfcApiResult | null>(null);
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [confirmationUrl, setConfirmationUrl] = useState("");

  useEffect(() => {
    if (!valid) return;
    let stopped = false;
    let checks = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let redirect: ReturnType<typeof setTimeout> | undefined;
    setState("checking");
    setData(null);
    setNotice("");
    setConfirmationUrl("");

    const verify = async () => {
      if (stopped) return;
      checks++;
      setBusy(true);
      setData(null); // Never retain stale retry permission.
      let poll = true;
      try {
        const result = unwrapHdfc(await checkStatus(orderId, false).unwrap());
        if (stopped) return;
        if (result.success !== true || Number(result.order_id) !== orderId)
          throw new Error("Unverified order");
        setData(result);
        setNotice("");
        const status = result.payment_status;
        const bank = String(result.gateway_status || "").toUpperCase();
        if (status === "paid") {
          poll = false;
          setState("paid");
          const storedReference = getPendingHdfcReference(orderId);
          clearHdfcCheckoutKey(orderId);
          // Confirm the reference belongs to this paid local order before navigating.
          const ref = result.order_reference || reference || storedReference;
          if (!ref) {
            setNotice(
              "Payment verified. Order reference is missing; contact support with your order ID to view the confirmation.",
            );
            return;
          }
          try {
            const confirmed = await getConfirmation(ref, false).unwrap();
            if (stopped) return;
            const d = confirmed.data;
            const candidates = [
              d?.order?.order_id,
              d?.summary?.order_id,
              ...(d?.orders || []).map((o) => o.order_id),
            ];
            if (
              confirmed.success !== true ||
              !candidates.some((id) => Number(id) === orderId)
            )
              throw new Error("Confirmation mismatch");
            const url = `/order-confirmation?${new URLSearchParams({ order_id: String(orderId), order_reference: ref }).toString()}`;
            setConfirmationUrl(url);
            redirect = setTimeout(() => {
              if (!stopped) router.replace(url);
            }, 1200);
          } catch {
            if (!stopped)
              setNotice(
                "Your payment is verified, but order details are unavailable. Check again or contact support. Do not pay again.",
              );
          }
          return;
        }
        if (status === "paid_review" || bank === "CHARGED") {
          poll = false;
          setState("paid_review");
        } else if (status === "cancelled") {
          poll = false;
          setState("cancelled");
        } else if (status === "failed" || DECLINED.has(bank)) {
          poll = false;
          setState("failed");
        } else if (status === "not_started") {
          poll = false;
          setState("pending");
          setNotice("Payment has not started for this order.");
        } else {
          setState("pending");
        }
      } catch {
        if (stopped) return;
        setData(null);
        setState("pending");
        setNotice(
          "Unable to verify payment right now. Make sure you are signed in to the account that placed the order. Do not pay again while verification is pending.",
        );
      } finally {
        if (!stopped) {
          setBusy(false);
          if (poll && checks < MAX_CHECKS) timer = setTimeout(verify, INTERVAL);
          else if (poll)
            setNotice(
              "Verification is taking longer than expected. Check status again or contact support. If money was deducted, do not pay again.",
            );
        }
      }
    };
    void verify();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      if (redirect) clearTimeout(redirect);
    };
  }, [
    valid,
    orderId,
    reference,
    checkStatus,
    getConfirmation,
    router,
    refresh,
  ]);

  const canContinue =
    valid &&
    !busy &&
    data?.success === true &&
    Number(data.order_id) === orderId &&
    ["pending", "failed", "cancelled"].includes(state) &&
    data.gateway_status !== "CHARGED" &&
    (data.can_retry === true || data.can_resume === true);
  const { title, text, Icon, color } = copy[state];
  const button =
    "flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F7FAF8] px-4 py-10">
      <div className="mb-7 text-2xl font-bold tracking-tight text-[#17231A]">
        IndieKonnect
      </div>
      <NewYearGreeting />
      <section
        aria-live="polite"
        className="w-full max-w-[460px] rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <div
          className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full ${color}`}
        >
          <Icon
            className={`h-10 w-10 ${state === "checking" ? "animate-spin" : ""}`}
          />
        </div>
        <h1 className="mt-6 text-center text-2xl font-semibold text-gray-900">
          {title}
        </h1>
        <p className="mt-3 text-center text-sm leading-relaxed text-gray-600">
          {text}
        </p>
        {valid && (
          <dl className="mt-6 space-y-3 rounded-xl border border-gray-100 bg-gray-50 p-4 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-gray-500">Order ID</dt>
              <dd className="font-semibold text-gray-900">#{orderId}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-gray-500">Payment gateway</dt>
              <dd className="font-medium text-gray-900">HDFC Bank</dd>
            </div>
          </dl>
        )}
        {notice && (
          <p
            role="status"
            className="mt-4 rounded-lg bg-amber-50 p-3 text-sm leading-relaxed text-amber-800"
          >
            {notice}
          </p>
        )}
        <div className="mt-6 space-y-3">
          {confirmationUrl && (
            <button
              type="button"
              onClick={() => router.replace(confirmationUrl)}
              className={`${button} bg-[#16845B] text-white hover:bg-[#126D4B]`}
            >
              View Order Confirmation <ArrowRight className="h-4 w-4" />
            </button>
          )}
          {valid && !confirmationUrl && (
            <button
              type="button"
              disabled={busy || state === "checking"}
              onClick={() => {
                setData(null);
                setState("checking");
                setRefresh((v) => v + 1);
              }}
              className={`${button} border border-[#16845B] text-[#16845B] hover:bg-green-50`}
            >
              {busy || state === "checking" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {busy || state === "checking"
                ? "Checking payment…"
                : "Check payment status"}
            </button>
          )}
          {canContinue && (
            <button
              type="button"
              className={`${button} bg-[#16845B] text-white hover:bg-[#126D4B]`}
              onClick={() => {
                const q = new URLSearchParams({
                  session: "true",
                  gateway: "hdfc",
                  order_id: String(orderId),
                });
                if (reference) q.set("order_reference", reference);
                router.replace(`/checkout?${q.toString()}`);
              }}
            >
              Continue Payment <ArrowRight className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => router.replace("/")}
            className="w-full py-2 text-sm font-medium text-gray-500 hover:text-gray-900"
          >
            Back to Homepage
          </button>
        </div>
        <div className="mt-5 flex items-center justify-center gap-2 border-t border-gray-100 pt-5 text-xs text-gray-500">
          <ShieldCheck className="h-4 w-4" /> Secure payment powered by HDFC
          Bank
        </div>
      </section>
      <p className="mt-6 max-w-sm text-center text-xs leading-relaxed text-gray-500">
        For payment assistance, contact IndieKonnect support with your order ID.
      </p>
    </main>
  );
}

export default function PaymentResultPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ResultContent />
    </Suspense>
  );
}
