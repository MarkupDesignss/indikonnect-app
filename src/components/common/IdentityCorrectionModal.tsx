"use client";

import { ArrowLeft } from "lucide-react";
import React, { useRef, useState } from "react";

export type CorrectionChallenge = {
  code?: string;
  correction_token: string;
  field: "email" | "phone";
  factor?: "email" | "phone" | null;
  phase: "owner_pending" | "owner_otp" | "owner_verified" | "new_otp";
};
export function readCorrectionChallenge(
  value: unknown,
): CorrectionChallenge | null {
  const v = value as { data?: unknown } | null;
  const b = (v?.data ?? v) as Partial<CorrectionChallenge> | null;
  if (
    !b ||
    b.code !== "IDENTITY_UPDATE_REQUIRED" ||
    !/^[a-f0-9]{64}$/.test(b.correction_token || "") ||
    !["email", "phone"].includes(b.field || "") ||
    !["owner_pending", "owner_otp", "owner_verified", "new_otp"].includes(
      b.phase || "",
    )
  )
    return null;
  return b as CorrectionChallenge;
}

type Reply = Partial<CorrectionChallenge> & {
  status?: boolean;
  message?: string;
  remaining_conflicts?: string[];
  errors?: Record<string, string[]>;
};
async function identityApi(
  stage: string,
  payload: Record<string, string>,
): Promise<Reply> {
  // Configure this to the SAME Laravel API base used by your existing RTK Query API.
  const base = process.env.NEXT_PUBLIC_IDENTITY_API_BASE_URL?.replace(
    /\/+$/,
    "",
  );
  if (!base)
    throw new Error(
      "Identity verification is not configured. Please contact support.",
    );
  const response = await fetch(`${base}/identity/${stage}`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
  });
  const body = (await response.json().catch(() => ({}))) as Reply;
  if (
    stage === "customer-start" &&
    response.status === 409 &&
    readCorrectionChallenge(body)
  )
    return body;
  if (!response.ok || body.status !== true) {
    const validation = Object.values(body.errors || {}).flat()[0];
    throw new Error(
      response.status === 429
        ? "Too many attempts. Try again later."
        : body.message ||
        validation ||
        "Unable to verify details. Please contact support.",
    );
  }
  return body;
}

interface Props {
  initial?: CorrectionChallenge | null;
  phone?: string;
  onClose: () => void;
  onCompleted: (remaining: string[]) => void;
}

export default function IdentityCorrectionModal({
  initial,
  phone,
  onClose,
  onCompleted,
}: Props) {
  const [challenge, setChallenge] = useState<CorrectionChallenge | null>(
    initial || null,
  );
  const [mode, setMode] = useState<"customer" | "support">(
    phone ? "customer" : "support",
  );
  const [email, setEmail] = useState("");
  const [supportCode, setSupportCode] = useState("");
  const [newContact, setNewContact] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const run = async (action: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to verify details.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const call = async (stage: string, extra: Record<string, string> = {}) => {
    if (!challenge) throw new Error("Verification expired. Start again.");
    return identityApi(stage, {
      correction_token: challenge.correction_token,
      ...extra,
    });
  };
  const changePhase = (
    phase: CorrectionChallenge["phase"],
    message: string,
  ) => {
    setChallenge((prev) => (prev ? { ...prev, phase } : null));
    setOtp("");
    setNotice(message);
  };
  const start = () =>
    run(async () => {
      if (mode === "customer") {
        const body = await identityApi("customer-start", {
          phone: phone || "",
          email: email.trim(),
        });
        const next = readCorrectionChallenge(body);
        if (!next)
          throw new Error("Unable to recover this account. Contact support.");
        setChallenge(next);
        setEmail("");
      } else {
        const token = supportCode.trim();
        if (!/^[a-f0-9]{64}$/.test(token))
          throw new Error("Enter the correction code provided by support.");
        const body = await identityApi("inspect", { correction_token: token });
        if (!body.field || !body.phase)
          throw new Error("Invalid correction code.");
        setChallenge({
          correction_token: token,
          field: body.field,
          factor: body.factor,
          phase: body.phase,
        });
        setSupportCode("");
      }
    });
  const ownerSend = () =>
    run(async () => {
      const r = await call("owner-send");
      changePhase(
        "owner_otp",
        r.message || "Code sent to your verified contact.",
      );
    });
  const ownerVerify = () =>
    run(async () => {
      const r = await call("owner-verify", { otp });
      changePhase("owner_verified", r.message || "Ownership verified.");
    });
  const newSend = () =>
    run(async () => {
      const r = await call("new-send", { new_contact: newContact.trim() });
      changePhase("new_otp", r.message || "Code sent to your new contact.");
    });
  const finish = () =>
    run(async () => {
      const r = await call("complete", { otp });
      setChallenge(null);
      setOtp("");
      setNewContact("");
      onCompleted(r.remaining_conflicts || []);
    });
  const field =
    challenge?.field === "phone" ? "mobile number" : "email address";
  const factor =
    challenge?.factor === "phone" ? "mobile number" : "email address";
  const buttonClass =
    "w-full rounded-xl bg-[#F9C744] px-4 py-3 font-semibold text-[#06101E] disabled:opacity-50";
  const inputClass =
    "w-full rounded-xl mt-2 border border-gray-300 px-3 py-3 text-[#06101E]";
  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center overflow-auto bg-black/60 p-4"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="identity-title"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
      >
        <h2 id="identity-title" className="text-xl font-bold text-[#06101E]">
          Verify and update your account
        </h2>
        <p className="text-sm text-gray-600">
          You must add missing contact details or resolve duplicate contacts
          before accessing your portal. No new account will be created.
        </p>
        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="rounded-lg bg-green-50 p-3 text-sm text-green-800"
          >
            {notice}
          </p>
        )}
        {!challenge && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void start();
            }}
            className="space-y-3"
          >
            {phone && (
              <div className="flex gap-4 text-sm">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMode("customer");
                    setError("");
                  }}
                  className={mode === "customer" ? "font-bold underline" : ""}
                >
                  Verify existing email
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMode("support");
                    setError("");
                  }}
                  className={mode === "support" ? "font-bold underline" : ""}
                >
                  Support code
                </button>
              </div>
            )}
            {mode === "customer" ? (
              <label className="block text-sm font-medium">
                Previously verified email address
                <input
                  type="email"
                  autoComplete="email"
                  required
                  disabled={busy}
                  className={inputClass}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            ) : (
              <label className="block text-sm font-medium text-gray-700">
                Correction code provided by support
                <input
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  required
                  disabled={busy}
                  className={inputClass}
                  value={supportCode}
                  onChange={(e) => setSupportCode(e.target.value)}
                />
              </label>
            )}
            <button className={buttonClass} disabled={busy} type="submit">
              {busy ? "Checking…" : "Continue"}
            </button>
          </form>
        )}
        {challenge?.phase === "owner_pending" && (
          <div className="space-y-3">
            <p className="text-sm">
              First verify your previously verified, unique {factor}. This
              verification does not sign you in.
            </p>
            <button
              type="button"
              disabled={busy}
              className={buttonClass}
              onClick={ownerSend}
            >
              {busy ? "Sending…" : "Send ownership code"}
            </button>
          </div>
        )}
        {challenge?.phase === "owner_otp" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ownerVerify();
            }}
            className="space-y-3"
          >
            <label className="block text-sm font-medium">
              Code sent to your existing {factor}
              <input
                className={inputClass}
                value={otp}
                disabled={busy}
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                required
                maxLength={6}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
              />
            </label>
            <button
              className={buttonClass}
              disabled={busy || otp.length !== 6}
              type="submit"
            >
              Verify ownership
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={ownerSend}
              className="text-sm underline"
            >
              Resend code
            </button>
          </form>
        )}
        {challenge?.phase === "owner_verified" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void newSend();
            }}
            className="space-y-3"
          >
            <p className="text-sm text-green-800">
              Ownership verified. Enter a new, unused contact.
            </p>
            <label className="block text-sm font-medium">
              New {field}
              <input
                required
                type={challenge.field === "email" ? "email" : "tel"}
                autoComplete={challenge.field === "email" ? "email" : "tel"}
                className={inputClass}
                disabled={busy}
                value={newContact}
                onChange={(e) => setNewContact(e.target.value)}
              />
            </label>
            <button
              type="submit"
              className={buttonClass}
              disabled={busy || !newContact.trim()}
            >
              Send verification code
            </button>
          </form>
        )}
        {challenge?.phase === "new_otp" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void finish();
            }}
            className="space-y-3"
          >
            <label className="block text-sm font-medium">
              Code sent to your new {field}
              <input
                required
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                className={inputClass}
                disabled={busy}
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
              />
            </label>
            <button
              type="submit"
              className={buttonClass}
              disabled={busy || otp.length !== 6}
            >
              Verify and update
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                changePhase(
                  "owner_verified",
                  "Enter the new contact to request another code.",
                )
              }
              className="text-sm underline"
            >
              Change contact / resend code
            </button>
          </form>
        )}
        <p className="text-xs text-gray-600">
          If you cannot verify ownership, both contacts are missing or in
          conflict, or your KYC needs review, contact support. Never share OTPs
          or passwords.
        </p>
        <button
          type="button"
          disabled={busy}
          className="w-full rounded-xl border border-gray-300 p-3 text-gray-600 text-sm font-medium flex items-center justify-center gap-2 hover:bg-gray-50 transition-colors"
          onClick={onClose}
        >
          <ArrowLeft size={16} />
          Back to login
        </button>
      </section>
    </div>
  );
}
