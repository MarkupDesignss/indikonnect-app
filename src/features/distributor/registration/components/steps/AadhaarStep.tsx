"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  ExternalLink,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import type { StepProps } from "../../types";
import {
  getRegistrationToken,
  normalizeSponsorPhone,
  useInitiateDigiLockerMutation,
  useCompleteDigiLockerMutation,
  type DigiLockerResult,
  isApprovedDigiLockerResult,
} from "@/lib/redux/api/distributor/distributorauthApis";

function safeAuthorizationUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname === "digilocker.meripehchaan.gov.in" &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash
      ? value
      : null;
  } catch {
    return null;
  }
}

const FALLBACK_TTL_MS = 20 * 60 * 1000;
const EXPIRED_MESSAGE =
  "Your verification session has expired. Please restart verification.";

type VerificationSession = {
  id: string;
  url: string;
  expiresAt: number;
  estimated: boolean;
};
type VerificationFailure = {
  status?: number | string;
  data?: {
    message?: string;
    code?: string;
    retry_after?: number;
    state?: string;
    errors?: { kyc?: string | string[] };
  };
};

function isClosedSession(error: unknown): boolean {
  const e = error as VerificationFailure;
  const data = e?.data;
  if (
    data?.state === "expired" ||
    data?.state === "failed" ||
    data?.state === "superseded" ||
    data?.code === "DOCUMENT_CONSENT_REQUIRED"
  )
    return true;
  const details = [
    data?.message,
    ...(Array.isArray(data?.errors?.kyc)
      ? data.errors.kyc
      : [data?.errors?.kyc]),
  ]
    .filter(Boolean)
    .join(" ");
  return (
    e?.status === 422 &&
    /verification session expired or closed|session (?:has )?expired|session (?:is )?closed|consent for both aadhaar and pan is required/i.test(
      details,
    )
  );
}

function formatRemaining(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function failureMessage(error: unknown): string {
  const e = error as VerificationFailure;
  if (e?.data?.code === "DOCUMENT_CONSENT_REQUIRED")
    return "Consent is incomplete. Restart verification, sign in again and grant access to both Aadhaar and PAN.";
  if (e?.status === 429) {
    const retryAfter = e.data?.retry_after;
    if (
      e.data?.code === "RESTART_COOLDOWN" &&
      typeof retryAfter === "number" &&
      Number.isFinite(retryAfter) &&
      retryAfter > 0
    ) {
      return `Please restart verification after ${Math.ceil(retryAfter)} seconds.`;
    }
    return e.data?.message || "Too many verification requests. Please try again later.";
  }
  if (e?.status === 503)
    return e.data?.code === "PROVIDER_SESSION_NOT_FRESH"
      ? "DigiLocker did not issue a new session. Please try again later."
      : "Verification service is unavailable. Please try again later or contact support.";
  const kyc = e?.data?.errors?.kyc;
  return (
    (Array.isArray(kyc) ? kyc[0] : kyc) ||
    e?.data?.message ||
    "Verification could not be completed. Please try again."
  );
}

/** The original tab holds the registration proof. The hosted consent page opens separately.
 * A browser redirect, URL query parameter, or local verification flag cannot complete KYC. */
export const AadhaarStep: React.FC<StepProps> = ({
  data,
  onChange,
  onNext,
  onBack,
  onBackToMobile,
}) => {
  const [initiate] = useInitiateDigiLockerMutation();
  const [complete] = useCompleteDigiLockerMutation();
  const [consent, setConsent] = useState(false);
  const [restartRequired, setRestartRequired] = useState(false);
  const [openedSessionId, setOpenedSessionId] = useState<string | null>(null);
  const [session, setSession] = useState<VerificationSession | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [retryAt, setRetryAt] = useState(0);
  const [verified, setVerified] = useState(false);
  const [pending, setPending] = useState(false);
  const [reviewPending, setReviewPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const previousSession = useRef<VerificationSession | null>(null);
  const advanced = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const phone = normalizeSponsorPhone(data.mobile);
  const remainingMs = session ? Math.max(0, session.expiresAt - clock) : 0;
  const expired = !!session && remainingMs === 0;
  const alreadyOpened = !!session && openedSessionId === session.id;
  const retrySeconds = Math.max(0, Math.ceil((retryAt - clock) / 1000));

  // Recalculate from an absolute timestamp, including after a backgrounded tab resumes.
  useEffect(() => {
    if (!session && !retryAt) return;
    const tick = () => setClock(Date.now());
    tick();
    const interval = window.setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [session, retryAt]);

  const confirmVerified = () => {
    onChange({ target: { name: "aadhaar_consent", value: true } } as any);
    onChange({ target: { name: "aadhaar_verified", value: true } } as any);
    onChange({ target: { name: "pan_verified", value: true } } as any);
    setVerified(true);
    setPending(false);
    setReviewPending(false);
    setSession(null);
    setRetryAt(0);
    // Only a successful, server-confirmed verification can advance the real flow.
    if (onNext && !advanced.current) {
      advanced.current = true;
      onNext();
    }
  };
  const begin = async (
    check: boolean,
    restart: boolean = true
  ) => {
    if (lock.current || verified || advanced.current) return;
    if (!check && Date.now() < retryAt) return;
    const token = getRegistrationToken();
    if (!phone || !token) {
      setError("Registration session missing. Verify both contacts again.");
      return;
    }
    if (!check && !consent) {
      setError("Please provide consent for both documents.");
      return;
    }
    if (check && !session) return;
    if (check && session && Date.now() >= session.expiresAt) {
      setClock(Date.now());
      setPending(false);
      setError(EXPIRED_MESSAGE);
      return;
    }
    const requestStartedAt = Date.now();
    lock.current = true;
    setBusy(true);
    setError("");
    setPending(false);
    if (!check) {
      setReviewPending(false);
      if (restart) {
        // Do not leave a consumed authorization URL available during or after a failed retry.
        if (session) previousSession.current = session;
        if (session || previousSession.current) setRestartRequired(true);
        setSession(null);
      }
    }
    try {
      const result: DigiLockerResult =
        check && session
          ? await complete({ phone, session_id: session.id }).unwrap()
          : await initiate({
            phone,
            consent: true,
            restart,
          }).unwrap();
      if (!mounted.current) return;
      if (getRegistrationToken() !== token) {
        setReviewPending(false);
        setError("Registration session changed. Verify both contacts again.");
        setSession(null);
        return;
      }
      if (isApprovedDigiLockerResult(result)) {
        // Both initiate and complete must confirm approved document evidence.
        confirmVerified();
        return;
      }
      // A passed document inspection is not an approved identity. Keep the
      // original session mounted and show a read-only bank preview instead of
      // changing the real registration step or submitting any bank information.
      const review = result as unknown as {
        status?: unknown;
        state?: unknown;
        code?: unknown;
        document_checks_passed?: unknown;
        document_ownership_approved?: unknown;
      };
      if (
        check &&
        review.status === false &&
        review.state === "pending_review" &&
        review.code === "KYC_REVIEW_REQUIRED" &&
        review.document_checks_passed === true &&
        review.document_ownership_approved === false
      ) {
        setReviewPending(true);
        return;
      }
      setReviewPending(false);
      if (!check && result.status === true && result.state === "created") {
        const url = safeAuthorizationUrl(result.authorization_url);
        if (
          !url ||
          !result.session_id ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            result.session_id,
          )
        ) {
          setError("Invalid verification session returned. Contact support.");
          return;
        }
        const prior = session ?? previousSession.current;
        if (restart && prior && (prior.id === result.session_id || prior.url === url)) {
          setRestartRequired(true);
          setSession(null);
          setError("DigiLocker returned the previous session. Please restart again later.");
          return;
        }
        // Backend should return the same authoritative expiry for new and reused sessions.
        const rawExpiry = (
          result as DigiLockerResult & { expires_at?: unknown }
        ).expires_at;
        const parsedExpiry =
          typeof rawExpiry === "string" &&
            /(?:Z|[+-]\d{2}:\d{2})$/i.test(rawExpiry)
            ? Date.parse(rawExpiry)
            : NaN;
        const hasServerExpiry = Number.isFinite(parsedExpiry);
        const sameSession = session?.id === result.session_id;
        const expiresAt = hasServerExpiry
          ? parsedExpiry
          : sameSession && session
            ? session.expiresAt
            : requestStartedAt + FALLBACK_TTL_MS;
        setClock(Date.now());
        setRestartRequired(false);
        setRetryAt(0);
        previousSession.current = { id: result.session_id, url, expiresAt, estimated: !hasServerExpiry };
        setSession({
          id: result.session_id,
          url,
          expiresAt,
          estimated: !hasServerExpiry && (!sameSession || !!session?.estimated),
        });
        if (expiresAt <= Date.now()) setError(EXPIRED_MESSAGE);
        return;
      }
      if (check && result.status === true && result.state === "pending") {
        setPending(true);
        return;
      }
      if (result.code === "DOCUMENT_CONSENT_REQUIRED" || result.state === "expired" || result.state === "failed" || result.state === "superseded") {
        setRestartRequired(true);
        setSession(null);
        setPending(false);
      }
      setError(
        result.message || "Verification is not complete. Please try again.",
      );
    } catch (e) {
      if (!mounted.current) return;
      if (getRegistrationToken() !== token) {
        setSession(null);
        setReviewPending(false);
        setPending(false);
        setError("Registration session changed. Verify both contacts again.");
        return;
      }
      const failure = e as VerificationFailure;
      if (!check && failure?.status === 429 && failure.data?.code === "RESTART_COOLDOWN" &&
          typeof failure.data.retry_after === "number" && Number.isFinite(failure.data.retry_after) && failure.data.retry_after > 0) {
        const now = Date.now();
        setClock(now);
        setRetryAt(now + Math.ceil(failure.data.retry_after) * 1000);
        setRestartRequired(true);
      }
      if (isClosedSession(e)) {
        setRestartRequired(true);
        setReviewPending(false);
        setSession(null);
        setPending(false);
        setError(failureMessage(e));
      } else {
        if (failure?.status === 409 || failure?.status === 401 || failure?.status === 403) {
          setReviewPending(false);
          setSession(null);
          setPending(false);
        }
        setError(failureMessage(e));
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  if (reviewPending) {
    return (
      <section className="space-y-5 text-[#06101E]" aria-label="Bank details preview">
        <div>
          <p className="text-xs font-semibold text-gray-500">Step 4 preview</p>
          <h2 className="text-xl font-bold">Bank Details</h2>
        </div>
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Aadhaar and PAN document checks passed.</p>
          <p className="mt-1">Account identity approval is pending. Bank details cannot be entered or verified until approval is confirmed.</p>
        </div>
        <fieldset disabled className="space-y-3 opacity-70">
          <legend className="sr-only">Bank details (locked)</legend>
          {["Account holder name", "Account number", "Confirm account number", "IFSC code", "Bank name", "Bank branch"].map((label) => (
            <label key={label} className="block space-y-1 text-sm font-medium">
              <span>{label}</span>
              <input disabled autoComplete="off" value="" readOnly placeholder="Available after identity approval" className="w-full rounded-xl border border-gray-200 bg-gray-100 px-4 py-3 text-sm" />
            </label>
          ))}
          <button type="button" disabled className="w-full cursor-not-allowed rounded-xl bg-gray-200 px-4 py-3 font-semibold text-gray-600">Verify Bank Account</button>
        </fieldset>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {session && !expired ? (
          <button type="button" disabled={busy} onClick={() => void begin(true)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F9C744] px-4 py-3 font-semibold disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Check approval status
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => { setReviewPending(false); setRestartRequired(true); setSession(null); setError(EXPIRED_MESSAGE); }} className="w-full rounded-xl border border-gray-200 px-4 py-3 font-medium disabled:opacity-50">Return to DigiLocker</button>
        )}
        <button type="button" disabled={busy} onClick={() => { setReviewPending(false); setError(""); }} className="text-sm underline text-gray-600 disabled:opacity-50">Back to verification status</button>
        <p className="text-xs text-gray-500">If approval remains pending, contact support. No bank information is collected on this preview.</p>
      </section>
    );
  }

  return (
    <section className="space-y-5 text-[#06101E]">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-[#F9C744]/20 p-3">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-xl font-bold">Verify with DigiLocker</h2>
          <p className="mt-1 text-sm text-gray-600">
            Complete Aadhaar and PAN verification together using
            government-issued documents. Each start or restart requests a fresh
            DigiLocker session; sign in and consent to both documents.
          </p>
        </div>
      </div>
      <div className="rounded-xl border border-gray-200 divide-y divide-gray-100">
        {(["Aadhaar", "PAN"] as const).map((name) => (
          <div key={name} className="flex items-center justify-between p-4">
            <span className="font-medium">{name}</span>
            <span
              className={
                verified
                  ? "flex items-center gap-1 text-green-700 text-sm"
                  : "text-gray-500 text-sm"
              }
            >
              {verified ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Verified
                </>
              ) : (
                "Not verified"
              )}
            </span>
          </div>
        ))}
      </div>
      {!verified && (
        <>
          <label className="flex items-start gap-3 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={consent}
              disabled={busy || !!session}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 accent-[#C9922A]"
            />
            <span>
              I consent to IndieKonnect retrieving and verifying my Aadhaar and
              PAN documents through DigiLocker for distributor identity
              verification.
            </span>
          </label>
          {!session && (
            <button
              type="button"
              disabled={!consent || busy || retrySeconds > 0}
              onClick={() => void begin(false, true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F9C744] px-4 py-3 font-semibold disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}{" "}
              {busy
                ? "Creating secure session…"
                : retrySeconds > 0
                   ? `Restart in ${retrySeconds}s`
                   : restartRequired
                   ? "Restart verification"
                   : "Start DigiLocker verification"}
            </button>
          )}
          {session && (
            <div className="space-y-3 rounded-xl bg-gray-50 p-4">
              {expired ? (
                <>
                  <p
                    role="status"
                    className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
                  >
                    {EXPIRED_MESSAGE}
                  </p>
                  <button
                    type="button"
                    disabled={busy || retrySeconds > 0}
                    onClick={() => void begin(false, true)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F9C744] py-3 font-semibold disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    {busy ? "Creating secure session…" : retrySeconds > 0 ? `Restart in ${retrySeconds}s` : "Restart verification"}
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between text-sm text-gray-700">
                    <span>
                      {session.estimated
                        ? "Estimated time remaining"
                        : "Session expires in"}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatRemaining(remainingMs)}
                    </span>
                  </div>
                  <p className="text-sm text-gray-700">
                    Open DigiLocker in a new tab, sign in when prompted and select
                    both Aadhaar and PAN on the consent screen. Then return to this tab and check your
                    verification status.
                  </p>
                  {!alreadyOpened ? (
                  <a
                    href={session.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-disabled={busy}
                    onClick={(e) => {
                      if (lock.current || Date.now() >= session.expiresAt) {
                        e.preventDefault();
                        setClock(Date.now());
                        if (Date.now() >= session.expiresAt) {
                          setPending(false);
                          setError(EXPIRED_MESSAGE);
                        }
                      } else {
                        setOpenedSessionId(session.id);
                      }
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl bg-[#F9C744] py-3 font-semibold ${busy ? "opacity-50" : ""}`}
                  >
                    Open DigiLocker <ExternalLink className="h-4 w-4" />
                  </a>
                  ) : (
                    <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">DigiLocker was opened. Complete verification in that tab, then check status here. If you closed it or verification failed, restart verification for a new link.</p>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void begin(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white py-3 font-medium disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />} Check
                    verification status
                  </button>
                  <button
                    type="button"
                    disabled={busy || retrySeconds > 0}
                    onClick={() => void begin(false, true)}
                    className="text-sm underline text-gray-600 disabled:opacity-50"
                  >
                    {retrySeconds > 0 ? `Restart in ${retrySeconds}s` : "Restart verification"}
                  </button>
                  <p className="text-xs text-gray-500">
                    Restart requests a fresh login and consent. Both documents must be selected.
                  </p>
                </>
              )}
            </div>
          )}
        </>
      )}
      {pending && !expired && (
        <p
          role="status"
          className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
        >
          Verification is pending. Complete the consent process and check again.
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {verified && (
        <div
          role="status"
          className="rounded-xl bg-green-50 p-4 text-sm text-green-800"
        >
          Both documents have been verified by the backend. Continue to bank
          verification.
        </div>
      )}
      <div className="flex flex-wrap justify-between gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={onBack}
          className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium disabled:opacity-50"
        >
          Back
        </button>
        {verified && (
          <button
            type="button"
            onClick={() => {
              if (advanced.current) return;
              advanced.current = true;
              onNext?.();
            }}
            className="rounded-xl bg-[#F9C744] px-5 py-3 font-semibold"
          >
            Continue to bank →
          </button>
        )}
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onBackToMobile}
        className="text-xs text-gray-500 underline disabled:opacity-50"
      >
        Verify email and mobile again
      </button>
      <p className="text-xs text-gray-500">
        Your registration remains subject to bank verification and admin
        approval. No document number or API credential is needed on this screen.
      </p>
    </section>
  );
};
export default AadhaarStep;
