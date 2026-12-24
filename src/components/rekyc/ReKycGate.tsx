"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { getAppType } from "@/lib/appConfig";
import {
  useReKycStatusQuery,
  useReKycStartMutation,
  useReKycCompleteMutation,
  useReKycBankMutation,
  type ReKycBankInput,
} from "@/lib/redux/api/distributor/rekycApi";

const SESSION_KEY = "distributor_rekyc_session";

const message = (error: any) => error?.data?.message || "Something went wrong. Please try again.";

function logout() {
  [
    "distributor_token",
    "distributor_refresh_token",
    "distributor_user_data",
    "distributor_user_type",
    "distributor_is_logged_in",
    "distributor_profile",
  ].forEach((key) => localStorage.removeItem(key));
  sessionStorage.removeItem(SESSION_KEY);
  window.location.replace("/distributor/login/");
}

/** Keeps a signed-in distributor out of the portal until re-KYC is done. The server enforces the same rule. */
export default function ReKycGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    setToken(getAppType() === "distributor" ? localStorage.getItem("distributor_token") : null);
  }, [pathname]);

  const { data, error, isLoading, refetch } = useReKycStatusQuery(token?.slice(-16) ?? "", {
    skip: !token,
    refetchOnMountOrArgChange: true,
  });

  if (!token) return <>{children}</>;
  if (isLoading) return <Screen title="Checking your account…" />;

  const status = (error as any)?.status;
  // 401 is handled by the API layer; 403/404 mean this check does not apply here.
  if (error && ![401, 403, 404].includes(status)) {
    return (
      <Screen title="We could not check your account">
        <p className="text-sm text-gray-600">{message(error)}</p>
        <button type="button" className={primary} onClick={() => refetch()}>Try again</button>
      </Screen>
    );
  }
  if (!data?.required) return <>{children}</>;

  return (
    <Screen title="Complete your KYC to continue">
      <p className="text-sm text-gray-600">
        Hello {data.full_name}. Your account stays registered. Please verify your identity and bank account
        once through DigiLocker to use the portal.
      </p>
      <p className="text-xs font-semibold text-gray-500">
        Step {data.step === "identity" ? "1" : "2"} of 2: {data.step === "identity" ? "Aadhaar and PAN" : "Bank account"}
      </p>
      {data.step === "identity" ? <Identity onDone={refetch} /> : <Bank onDone={refetch} />}
    </Screen>
  );
}

function Screen({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-8 text-gray-900">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-[#06101E]">{title}</h1>
        {children}
        <button type="button" onClick={logout} className="w-full text-center text-sm text-gray-500 underline">
          Log out
        </button>
      </div>
    </main>
  );
}

const primary =
  "w-full rounded-xl bg-[#F9C744] px-5 py-3 text-sm font-semibold text-[#06101E] disabled:cursor-not-allowed disabled:opacity-50";
const field = "w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm";

function Problem({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{text}</p>
  ) : null;
}

function Identity({ onDone }: { onDone: () => void }) {
  const [start, { isLoading: starting }] = useReKycStartMutation();
  const [complete, { isLoading: checking }] = useReKycCompleteMutation();
  const [consent, setConsent] = useState(false);
  const [session, setSession] = useState<string>(() => sessionStorage.getItem(SESSION_KEY) || "");
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");

  const forget = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setSession("");
  };

  const openDigiLocker = async (restart: boolean) => {
    setProblem("");
    setNote("");
    // Opened during the click so the browser does not block it.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const res = await start({ restart }).unwrap();
      sessionStorage.setItem(SESSION_KEY, res.session_id);
      setSession(res.session_id);
      if (tab) tab.location.href = res.authorization_url;
      else window.location.assign(res.authorization_url);
    } catch (e) {
      tab?.close();
      setProblem(message(e));
    }
  };

  const check = async () => {
    setProblem("");
    setNote("");
    try {
      const res = await complete(session).unwrap();
      if (res.state === "pending") {
        setNote("DigiLocker has not finished yet. Complete it in the other tab, then check again.");
        return;
      }
      forget();
      onDone();
    } catch (e: any) {
      if (e?.status === 409 || e?.status === 422) forget();
      setProblem(message(e));
    }
  };

  return (
    <div className="space-y-3">
      <label className="flex items-start gap-2 text-sm text-gray-600">
        <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        I agree to share my Aadhaar and PAN details from DigiLocker with IndieKonnect for KYC verification.
      </label>
      <Problem text={problem} />
      {note && <p className="text-sm text-amber-700">{note}</p>}
      {session ? (
        <>
          <button type="button" className={primary} disabled={checking} onClick={check}>
            {checking ? "Checking…" : "I have finished in DigiLocker"}
          </button>
          <button type="button" className="w-full text-sm underline disabled:opacity-50" disabled={!consent || starting}
            onClick={() => openDigiLocker(true)}>
            Open DigiLocker again
          </button>
        </>
      ) : (
        <button type="button" className={primary} disabled={!consent || starting} onClick={() => openDigiLocker(false)}>
          {starting ? "Opening…" : "Verify with DigiLocker"}
        </button>
      )}
    </div>
  );
}

function Bank({ onDone }: { onDone: () => void }) {
  const [save, { isLoading }] = useReKycBankMutation();
  const [problem, setProblem] = useState("");
  const [form, setForm] = useState<ReKycBankInput>({
    bank_ifsc: "", account_number: "", confirm_account_number: "", bank_name: "", branch_name: "", account_type: "savings",
  });
  const set = (name: keyof ReKycBankInput, value: string) => setForm((old) => ({ ...old, [name]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setProblem("");
    if (form.account_number !== form.confirm_account_number) return setProblem("Account numbers do not match.");
    try {
      await save(form).unwrap();
      window.location.reload();
    } catch (e: any) {
      setProblem(message(e));
      if (e?.status === 409) onDone();
    }
  };

  const inputs: [keyof ReKycBankInput, string][] = [
    ["bank_ifsc", "IFSC code"], ["account_number", "Account number"], ["confirm_account_number", "Confirm account number"],
    ["bank_name", "Bank name"], ["branch_name", "Branch name"],
  ];

  return (
    <form onSubmit={submit} autoComplete="off" className="space-y-3">
      {inputs.map(([name, label]) => (
        <label key={name} className="block text-sm text-gray-600">
          {label}
          <input required className={field} value={form[name]}
            type={name === "account_number" ? "password" : "text"}
            autoComplete={name === "account_number" ? "new-password" : "off"}
            onChange={(e) => set(name, name === "bank_ifsc" ? e.target.value.toUpperCase() : e.target.value)} />
        </label>
      ))}
      <label className="block text-sm text-gray-600">
        Account type
        <select className={field} value={form.account_type} onChange={(e) => set("account_type", e.target.value)}>
          <option value="savings">Savings</option>
          <option value="current">Current</option>
        </select>
      </label>
      <p className="text-xs text-gray-500">The account must be in your own name.</p>
      <Problem text={problem} />
      <button type="submit" className={primary} disabled={isLoading}>
        {isLoading ? "Verifying…" : "Verify bank account"}
      </button>
    </form>
  );
}
