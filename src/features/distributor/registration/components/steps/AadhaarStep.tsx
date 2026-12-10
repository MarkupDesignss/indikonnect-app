"use client";

import React, { useRef, useState } from "react";
import { ShieldCheck, ExternalLink, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import type { StepProps } from "@/features/distributor/registration/types/index";
import {
  getRegistrationToken, normalizeSponsorPhone,
  useInitiateDigiLockerMutation, useCompleteDigiLockerMutation,
  type DigiLockerResult,
} from "@/lib/redux/api/distributor/distributorauthApis";

function safeAuthorizationUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "digilocker.meripehchaan.gov.in" && !url.username && !url.password && !url.port && !url.hash ? value : null;
  } catch { return null; }
}

function failureMessage(error: unknown): string {
  const e = error as { status?: number; data?: { message?: string; code?: string; state?: string } };
  if (e?.status === 429) return "Too many verification requests. Please try again later.";
  if (e?.status === 503) return "Verification service is unavailable. Please try again later or contact support.";
  return e?.data?.message || "Verification could not be completed. Please try again.";
}

/** The original tab holds the registration proof. The hosted consent page opens separately.
 * A browser redirect, URL query parameter, or local verification flag cannot complete KYC. */
export const AadhaarStep: React.FC<StepProps> = ({ data, onChange, onNext, onBack, onBackToMobile }) => {
  const [initiate] = useInitiateDigiLockerMutation();
  const [complete] = useCompleteDigiLockerMutation();
  const [consent, setConsent] = useState(false);
  const [session, setSession] = useState<{ id: string; url: string } | null>(null);
  const [verified, setVerified] = useState(false);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const advanced = useRef(false);
  const phone = normalizeSponsorPhone(data.mobile);

  const confirmVerified = () => {
    onChange({ target: { name: "aadhaar_consent", value: true } } as any);
    onChange({ target: { name: "aadhaar_verified", value: true } } as any);
    onChange({ target: { name: "pan_verified", value: true } } as any);
    setVerified(true); setPending(false); setSession(null);
  };
  const begin = async (check: boolean) => {
    if (lock.current || verified || advanced.current) return;
    const token = getRegistrationToken();
    if (!phone || !token) { setError("Registration session missing. Verify both contacts again."); return; }
    if (!check && !consent) { setError("Please provide consent for both documents."); return; }
    if (check && !session) return;
    lock.current = true; setBusy(true); setError(""); setPending(false);
    try {
      const result: DigiLockerResult = check && session
        ? await complete({ phone, session_id: session.id }).unwrap()
        : await initiate({ phone, consent: true }).unwrap();
      if (getRegistrationToken() !== token) { setError("Registration session changed. Verify both contacts again."); setSession(null); return; }
      if (result.status === true && result.state === "verified" && result.next_step === 5 && (!check || (result.aadhaar_verified === true && result.pan_verified === true))) {
        // Initiate returns verified/next_step without flags when server evidence already exists.
        confirmVerified(); return;
      }
      if (!check && result.status === true && result.state === "created") {
        const url = safeAuthorizationUrl(result.authorization_url);
        if (!url || !result.session_id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result.session_id)) {
          setError("Invalid verification session returned. Contact support."); return;
        }
        setSession({ id: result.session_id, url }); return;
      }
      if (check && result.status === true && result.state === "pending") { setPending(true); return; }
      if (result.state === "expired" || result.state === "failed") setSession(null);
      setError(result.message || "Verification is not complete. Please try again.");
    } catch (e) {
      const failure = e as { status?: number; data?: { state?: string } };
      if (failure?.data?.state === "expired" || failure?.data?.state === "failed" || failure?.status === 409) setSession(null);
      setError(failureMessage(e));
    } finally { lock.current = false; setBusy(false); }
  };

  return <section className="space-y-5 text-[#06101E]">
    <div className="flex items-start gap-3">
      <div className="rounded-xl bg-[#F9C744]/20 p-3"><ShieldCheck className="h-6 w-6" /></div>
      <div><h2 className="text-xl font-bold">Verify with DigiLocker</h2><p className="mt-1 text-sm text-gray-600">Complete Aadhaar and PAN verification together using government-issued documents.</p></div>
    </div>
    <div className="rounded-xl border border-gray-200 divide-y divide-gray-100">
      {(["Aadhaar", "PAN"] as const).map(name => <div key={name} className="flex items-center justify-between p-4"><span className="font-medium">{name}</span><span className={verified ? "flex items-center gap-1 text-green-700 text-sm" : "text-gray-500 text-sm"}>{verified ? <><CheckCircle2 className="h-4 w-4"/> Verified</> : "Not verified"}</span></div>)}
    </div>
    {!verified && <>
      <label className="flex items-start gap-3 text-sm text-gray-700"><input type="checkbox" checked={consent} disabled={busy || !!session} onChange={e => setConsent(e.target.checked)} className="mt-1 accent-[#C9922A]"/><span>I consent to IndieKonnect retrieving and verifying my Aadhaar and PAN documents through DigiLocker for distributor identity verification.</span></label>
      {!session && <button type="button" disabled={!consent || busy} onClick={() => void begin(false)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F9C744] px-4 py-3 font-semibold disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin"/>} {busy ? "Creating secure session…" : "Start DigiLocker verification"}</button>}
      {session && <div className="space-y-3 rounded-xl bg-gray-50 p-4">
        <p className="text-sm text-gray-700">Open DigiLocker in a new tab and grant access to both documents. Then return to this tab and check your verification status.</p>
        <a href={session.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-xl bg-[#F9C744] py-3 font-semibold">Open DigiLocker <ExternalLink className="h-4 w-4"/></a>
        <button type="button" disabled={busy} onClick={() => void begin(true)} className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white py-3 font-medium disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin"/>} Check verification status</button>
        <button type="button" disabled={busy} onClick={() => { setSession(null); setPending(false); setError(""); }} className="text-sm underline text-gray-600 disabled:opacity-50">Restart verification</button>
      </div>}
    </>}
    {pending && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Verification is pending. Complete the consent process and check again.</p>}
    {error && <div role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800"><AlertTriangle className="h-4 w-4 shrink-0"/>{error}</div>}
    {verified && <div role="status" className="rounded-xl bg-green-50 p-4 text-sm text-green-800">Both documents have been verified by the backend. Continue to bank verification.</div>}
    <div className="flex flex-wrap justify-between gap-3">
      <button type="button" disabled={busy} onClick={onBack} className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium disabled:opacity-50">Back</button>
      {verified && <button type="button" onClick={() => { if (advanced.current) return; advanced.current = true; onNext?.(); }} className="rounded-xl bg-[#F9C744] px-5 py-3 font-semibold">Continue to bank →</button>}
    </div>
    <button type="button" disabled={busy} onClick={onBackToMobile} className="text-xs text-gray-500 underline disabled:opacity-50">Verify email and mobile again</button>
    <p className="text-xs text-gray-500">Your registration remains subject to bank verification and admin approval. No document number or API credential is needed on this screen.</p>
  </section>;
};
export default AadhaarStep;
