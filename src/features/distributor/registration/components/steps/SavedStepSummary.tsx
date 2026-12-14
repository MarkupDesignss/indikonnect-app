"use client";
import React from "react";
import { CheckCircle2 } from "lucide-react";
import { type SavedRegistration, savedText, maskedLast4, isSavedConsent } from "../../resume";

type Props = { step: number; saved: SavedRegistration; onNext: () => void; onBack?: () => void };
export function SavedStepSummary({step,saved,onNext,onBack}:Props) {
  const u=saved.user, p=saved.profile;
  const text=(v:unknown)=>savedText(v)||"Not available";
  const details: Record<number,{title:string; fields:[string,string][]}> = {
    0:{title:"Personal Information",fields:[["Full name",text(u.full_name)],["Date of birth",text(savedText(u.date_of_birth).split(/[T ]/)[0])],["Email",text(u.email)],["Email verification","Verified in current session"],["Mobile",text(u.phone)],["Mobile verification","Verified in current session"],["Password","Not displayed for security — no re-entry required for this completed step"]]},
    1:{title:"Sponsor & Placement",fields:[["Sponsor BA ID",text(u.sponsor_id)],["Preferred placement BA ID",text(u.preferred_placement_ba_id)],["Tracking centre",text(u.placement_tracking_centre)],["Placement leg",text(u.placement_leg)]]},
    2:{title:"Identity verification",fields:[["Aadhaar",maskedLast4(u.aadhaar_last4)],["PAN",maskedLast4(u.pan_last4)],["Document status","Saved verification"]]},
    3:{title:"Bank Details",fields:[["Account holder",text(p.bank_holder_name)],["Bank",text(p.bank_name)],["Branch",text(p.branch_name)],["IFSC",text(p.bank_ifsc)],["Account type",text(p.account_type)],["Account number",maskedLast4(u.account_last4)],["Entity type",text(p.type_of_entity)],["Title",text(p.title)]]},
    4:{title:"Location",fields:[["Location consent",isSavedConsent(u.location_consent_given)?"Granted":"Declined"],["Saved location",isSavedConsent(u.location_consent_given)&&p.latitude!=null&&p.longitude!=null?"Recorded":"Not displayed"]]},
  };
  const item=details[step];
  if (!item) return null;
  return <section className="space-y-4" aria-label={item.title}>
    <div className="flex items-center gap-2">
      <CheckCircle2 className="h-5 w-5 text-green-700"/>
      <h2 className="text-xl font-semibold text-black">{item.title}</h2>
    </div>
    <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">
      Saved details loaded from the server. You can continue without re-entering them. Final registration checks still apply.
    </div>
    <dl className="grid gap-3 rounded-xl border border-gray-200 p-4 sm:grid-cols-2">
      {item.fields.map(([label,value])=>
        <div key={label} className="min-w-0">
          <dt className="text-xs text-gray-500">{label}</dt>
          <dd className="break-words text-sm font-medium text-black">{value}</dd>
        </div>
      )}
    </dl>
    <button type="button" onClick={onNext} className="w-full rounded-xl bg-[#F9C744] px-4 py-3 font-semibold text-black">Continue</button>
    {onBack && <button type="button" onClick={onBack} className="rounded-xl border border-gray-200 px-5 py-3 text-sm text-black">Back</button>}
    <p className="text-xs text-gray-500">Saved verified information is read-only. Contact support if a correction is required.</p>
  </section>;
}