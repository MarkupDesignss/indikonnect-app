type Fields = Record<string, unknown>;
export type SavedRegistration = { user: Fields; profile: Fields; completed: Fields; next: number };
const record = (v: unknown): Fields | null => v !== null && typeof v === "object" && !Array.isArray(v) ? v as Fields : null;
const yes = (v: unknown) => v === true || v === 1 || v === "1";
const no = (v: unknown) => v === false || v === 0 || v === "0";
const present = (v: unknown) => typeof v === "string" ? v.trim() !== "" : typeof v === "number" && Number.isFinite(v);
export function readSavedRegistration(response: unknown): SavedRegistration | null {
  const r = record(response), data = record(r?.step_data), u = record(data?.user), c = record(r?.completed_steps);
  if (r?.status !== true || !u || !c || !no(u.is_registered)) return null;
  const p = record(data?.distributor_profile) || {};
  const saved = Number(u.registration_step ?? 0);
  if (!Number.isInteger(saved) || saved < 0 || saved > 6) return null;
  if (u.account_type !== "distributor" && !(u.account_type === "customer" && saved === 0 && !present(u.distributor_id))) return null;
  if (!yes(u.phone_verified) || !present(u.email_verified_at) || !present(u.email) || !present(u.phone)) return null;
  let next = 0;
  if (saved >= 1 && c.step_1_personal_info === true && present(u.full_name) && present(u.date_of_birth) && present(u.email) && present(u.phone)) {
    next = 1;
    if (saved >= 2 && c.step_2_sponsor === true && present(u.sponsor_id) && present(u.preferred_placement_ba_id) && present(u.placement_tracking_centre) && ["left", "right"].includes(String(u.placement_leg).toLowerCase())) {
      next = 2;
      if (saved >= 4 && c.step_3_aadhaar === true && c.step_4_pan === true && yes(p.aadhaar_verified) && yes(p.pan_verified)) {
        next = 3;
        if (saved >= 5 && c.step_5_bank === true && yes(p.bank_verified) && present(p.bank_name) && present(u.account_last4)) {
          next = 4;
          // Location consent can be declined; never infer completion from coordinates alone.
          const consent = u.location_consent_given;
          if (saved >= 6 && c.step_6_location === true && (yes(consent) || no(consent))) next = 5;
        }
      }
    }
  }
  return {user:u, profile:p, completed:c, next};
}
export function resolveRegistrationResumeStep(response: unknown): number {
  return readSavedRegistration(response)?.next ?? 0;
}
export const savedText = (v: unknown): string => typeof v === "string" || typeof v === "number" ? String(v) : "";
export const isSavedConsent = yes;
// Never display or resubmit a raw document/account number, even if API shape changes.
export function maskedLast4(v: unknown): string {
  const m = savedText(v).match(/^(?:[xX*• -]*)([A-Za-z0-9]{4})$/);
  return m ? `•••• ${m[1]}` : "Not displayed";
}

// Public metadata is not authentication and never unlocks a form or saved data.
export function publicResumeHint(response: unknown): number | null {
  const r = record(response);
  if (r?.status !== true || !yes(r.exists) || !no(r.is_registered)) return null;
  const current = Number(r.current_step);
  const next = Number(r.next_step);
  if (!Number.isInteger(current) || current < 1 || current > 6 || next !== current + 1) return null;
  return backendCompletedToVisible(current);
}

export function isRegistrationProofError(error: unknown): boolean {
  const e = record(error), body = record(e?.data), errors = record(body?.errors);
  if (e?.status === 401 || e?.status === 403) return true;
  if (e?.status !== 422 && e?.status !== 409) return false;
  if (body?.code === "REGISTRATION_SESSION_REQUIRED" || Object.prototype.hasOwnProperty.call(errors || {}, "temp_token")) return true;
  const text = [body?.message, ...Object.values(errors || {}).flat()].filter(v => typeof v === "string").join(" ");
  return /verify both (?:phone and email|contacts)|registration verification expired|registration session does not match|verify both contacts again/i.test(text);
}

// UI indices 0–5; backend step 4 (PAN) is included in DigiLocker.
export const BACKEND_STEPS = [1, 2, 3, 5, 6, 7] as const;
export const STEP_TITLES = ["Identity", "Sponsor", "KYC", "Bank", "Location", "Review"] as const;
export function backendCompletedToVisible(completed: number): number {
  if (!Number.isInteger(completed) || completed < 0 || completed > 6) throw new Error("Invalid registration progress");
  return completed <= 2 ? completed : completed - 1;
}
export function backendStepFor(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= BACKEND_STEPS.length) throw new Error("Invalid registration step");
  return String(BACKEND_STEPS[index]);
}
export function canOpenSavedStep(index: number, current: number, unlocked: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < BACKEND_STEPS.length &&
    current >= 0 && index !== current && index <= unlocked;
}
export function previousNavigationStep(current: number): number {
  return Math.max(0, current - 1);
}
export function nextNavigationStep(current: number, _unlocked?: number): number {
  return Math.min(current + 1, BACKEND_STEPS.length - 1);
}
