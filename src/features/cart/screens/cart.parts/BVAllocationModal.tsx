"use client";

import {
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";
import CheckoutProgress from "@/features/cart/screens/cart.parts/CheckoutProgress";
import { useUpdateCVAllocationMutation } from "@/lib/redux/api/checkoutApi";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  Minus,
  Plus,
  X,
} from "lucide-react";

export interface IgniteCVPreview {
  main_ba_id?: string;
  total_cv?: number | string;
  base_product_cv?: number | string;
  allocations?: Array<{
    target?: string;
    extra_tc?: number;
    label?: string;
    extra_tc_label?: string;
    cv?: number | string;
    reason?: string;
    placement_member_id?: number;
    placement_ba_id?: string;
    side?: number;
  }>;
  extra_tcs?: Array<{
    index?: number;
    label?: string;
    placement_member_id?: number;
    placement_ba_id?: string;
    side?: number;
    cv?: number | string;
    allocated_cv?: number | string;
    cv_to_add?: number | string;
    current_bv?: number | string;
    current_bv_on_tc?: number | string;
    tc_number?: string | number;
    tc?: string | number;
    name?: string;
  }>;
  summary?: {
    total_cv?: number | string;
    base_product_cv?: number | string;
    nodes?: Record<
      string,
      {
        ba_id?: string;
        cv_allocated?: number | string;
        current_bv?: number | string;
        already_qualified?: boolean;
        needs_cv?: number | string;
      }
    >;
  };
}

export interface BVAllocationSelection {
  target: string;
  extra_tc: number | null;
  cv: string;
  reason: string;
  placement_member_id?: number;
  placement_ba_id?: string;
  side?: number;
}

interface AllocationRow {
  target: string;
  extraTc: number | null;
  label: string;
  baId: string;
  side?: number;
  amount: string;
  placementMemberId?: number;
  reason: string;
}

interface BVAllocationModalProps {
  isOpen: boolean;
  preview?: IgniteCVPreview | null;
  isSubmitting?: boolean;
  onClose: () => void;
  /** Return false when the parent rejected navigation; otherwise keep the loader visible. */
  onContinue: (allocations: BVAllocationSelection[]) => boolean | void;
}

const MODAL_Z_INDEX = 2147483000;

const toNumber = (value: unknown): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

const formatCV = (value: number): string =>
  value.toLocaleString("en-IN", { maximumFractionDigits: 4 });

const normalizeTcLabel = (value: unknown): string | null => {
  if (value === undefined || value === null || !String(value).trim()) {
    return null;
  }

  const raw = String(value).trim();
  const number = raw.replace(/^TC[\s-]*/i, "").trim();
  return number ? `TC ${number}` : raw;
};

const getTcLabel = (
  tc: NonNullable<IgniteCVPreview["extra_tcs"]>[number] | undefined,
  index: number,
  allocation?: NonNullable<IgniteCVPreview["allocations"]>[number],
): string => {
  // Always prefer the explicit labels returned by the preview API.
  const explicitLabel =
    normalizeTcLabel(tc?.label) ??
    normalizeTcLabel(allocation?.label) ??
    normalizeTcLabel(allocation?.extra_tc_label) ??
    normalizeTcLabel(tc?.tc_number) ??
    normalizeTcLabel(tc?.tc) ??
    normalizeTcLabel(tc?.name);

  if (explicitLabel) return explicitLabel;

  const suffix = String(tc?.placement_ba_id ?? "").match(/-(\d+)$/)?.[1];
  return `TC ${suffix || String(index + 1).padStart(3, "0")}`;
};

function buildRows(preview?: IgniteCVPreview | null): AllocationRow[] {
  if (!preview) return [];

  const extraTcs = Array.isArray(preview.extra_tcs) ? preview.extra_tcs : [];
  const allocations = Array.isArray(preview.allocations)
    ? preview.allocations
    : [];
  const targetIndexes = new Set<number>();

  extraTcs.forEach((tc, index) => {
    const itemIndex = Number.isInteger(Number(tc?.index))
      ? Number(tc.index)
      : index;
    targetIndexes.add(itemIndex);
  });

  allocations.forEach((allocation, index) => {
    const targetMatch = String(allocation?.target ?? "").match(/^extra_tc:(\d+)$/);
    const extraTc = allocation?.extra_tc;

    if (targetMatch) {
      targetIndexes.add(Number(targetMatch[1]));
    } else if (extraTc !== undefined && extraTc !== null) {
      targetIndexes.add(Number(extraTc));
    } else if (extraTcs.length === 0) {
      targetIndexes.add(index);
    }
  });

  const rows = Array.from(targetIndexes)
    .filter((index) => Number.isInteger(index) && index >= 0)
    .sort((a, b) => a - b)
    .map((targetIndex): AllocationRow => {
      const tc =
        extraTcs.find((item, index) => {
          const itemIndex = Number.isInteger(Number(item?.index))
            ? Number(item.index)
            : index;
          return itemIndex === targetIndex;
        }) ?? undefined;

      const target = `extra_tc:${targetIndex}`;
      const allocation = allocations.find((item, index) => {
        if (String(item?.target ?? "") === target) return true;
        if (item?.extra_tc !== undefined && Number(item.extra_tc) === targetIndex) {
          return true;
        }
        return extraTcs.length === 0 && index === targetIndex;
      });

      const baId = String(
        tc?.placement_ba_id ?? allocation?.placement_ba_id ?? "—",
      );
      const memberId =
        tc?.placement_member_id ?? allocation?.placement_member_id;
      const initialAmount = toNumber(
        allocation?.cv ?? tc?.allocated_cv ?? tc?.cv_to_add ?? tc?.cv,
      );

      return {
        target,
        extraTc: targetIndex,
        label: getTcLabel(tc, targetIndex, allocation),
        baId,
        side: tc?.side ?? allocation?.side,
        amount: String(initialAmount),
        placementMemberId:
          memberId !== undefined && Number.isFinite(Number(memberId))
            ? Number(memberId)
            : undefined,
        reason: String(allocation?.reason ?? "extra_tc"),
      };
    });

  // Preserve additional allocation targets returned by the preview API.
  allocations.forEach((allocation, index) => {
    const target = String(allocation?.target ?? "").trim();
    if (!target || rows.some((row) => row.target === target)) return;

    const match = target.match(/^extra_tc:(\d+)$/);
    const extraTc =
      allocation?.extra_tc !== undefined && allocation?.extra_tc !== null
        ? Number(allocation.extra_tc)
        : match
          ? Number(match[1])
          : null;

    rows.push({
      target,
      extraTc,
      label: getTcLabel(undefined, index, allocation),
      baId: String(allocation?.placement_ba_id ?? "—"),
      amount: String(toNumber(allocation?.cv)),
      placementMemberId:
        allocation?.placement_member_id !== undefined
          ? Number(allocation.placement_member_id)
          : undefined,
      side: allocation?.side,
      reason: String(allocation?.reason ?? "manual"),
    });
  });

  return rows;
}

export default function BVAllocationModal({
  isOpen,
  preview,
  isSubmitting = false,
  onClose,
  onContinue,
}: BVAllocationModalProps) {
  const [rows, setRows] = useState<AllocationRow[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isContinuing, setIsContinuing] = useState(false);
  const [updateCVAllocation, { isLoading: isUpdatingCV }] =
    useUpdateCVAllocationMutation();

  const busy = isSubmitting || isUpdatingCV || isContinuing;

  const totalCV = useMemo(
    () =>
      toNumber(
        preview?.total_cv ??
          preview?.summary?.total_cv ??
          preview?.base_product_cv ??
          preview?.summary?.base_product_cv,
      ),
    [preview],
  );

  useEffect(() => {
    if (isOpen) {
      setRows(buildRows(preview));
      setSubmitError(null);
      setIsContinuing(false);
    } else {
      setIsContinuing(false);
    }
  }, [isOpen, preview]);

  // Lock page scrolling and allow Escape only while the modal is idle.
  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, busy, onClose]);

  // Warn before a user refreshes/closes the tab while allocation/navigation is running.
  useEffect(() => {
    if (!isOpen || !isContinuing) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isOpen, isContinuing]);

  const allocatedCV = useMemo(
    () => rows.reduce((sum, row) => sum + toNumber(row.amount), 0),
    [rows],
  );
  const remainingCV = Math.max(0, totalCV - allocatedCV);
  const hasExceededLimit = allocatedCV > totalCV + 0.0001;
  const hasEligibleTargets = rows.length > 0;

  const getRowMaximum = (target: string): number => {
    const allocatedElsewhere = rows.reduce(
      (sum, row) => sum + (row.target === target ? 0 : toNumber(row.amount)),
      0,
    );
    return Math.max(0, totalCV - allocatedElsewhere);
  };

  const updateAmount = (target: string, rawValue: string) => {
    setRows((current) => {
      const otherTotal = current.reduce(
        (sum, row) => sum + (row.target === target ? 0 : toNumber(row.amount)),
        0,
      );
      const rowMaximum = Math.max(0, totalCV - otherTotal);

      return current.map((row) => {
        if (row.target !== target) return row;
        if (rawValue.trim() === "") return { ...row, amount: "" };

        const parsed = Number(rawValue);
        if (!Number.isFinite(parsed)) return row;

        const safeValue = Math.max(0, Math.min(parsed, rowMaximum));
        return {
          ...row,
          amount: String(Math.round(safeValue * 10000) / 10000),
        };
      });
    });
  };

  const adjustAmount = (target: string, direction: "increase" | "decrease") => {
    const row = rows.find((item) => item.target === target);
    if (!row) return;

    const currentAmount = toNumber(row.amount);
    const nextAmount =
      direction === "increase"
        ? Math.min(getRowMaximum(target), currentAmount + 1)
        : Math.max(0, currentAmount - 1);

    updateAmount(target, String(nextAmount));
  };

  const handleContinue = async () => {
    if (busy || hasExceededLimit || !hasEligibleTargets) return;

    const result: BVAllocationSelection[] = rows.map((row) => ({
      target: row.target,
      extra_tc: row.extraTc,
      cv: toNumber(row.amount).toFixed(4),
      reason: row.reason,
      ...(row.placementMemberId !== undefined
        ? { placement_member_id: row.placementMemberId }
        : {}),
      ...(row.baId !== "—" ? { placement_ba_id: row.baId } : {}),
      ...(row.side !== undefined ? { side: row.side } : {}),
    }));

    const allocationsPayload = result.map((item) => {
      const targetMatch = item.target.match(/^extra_tc:(\d+)$/);
      const extraTc =
        item.extra_tc !== null && Number.isInteger(item.extra_tc)
          ? item.extra_tc
          : Number(targetMatch?.[1]);

      if (!Number.isInteger(extraTc) || extraTc < 0) {
        throw new Error("Invalid TC allocation index");
      }

      return {
        extra_tc: extraTc,
        cv: toNumber(item.cv),
      };
    });

    const extraTcsPayload = result.map((item) => ({
      ...(item.placement_member_id !== undefined
        ? { placement_member_id: item.placement_member_id }
        : {}),
      ...(item.placement_ba_id
        ? { placement_ba_id: item.placement_ba_id }
        : {}),
      ...(item.side !== undefined ? { side: item.side } : {}),
    }));

    try {
      setSubmitError(null);
      setIsContinuing(true);

      await updateCVAllocation({
        allocations: allocationsPayload,
        extra_tcs: extraTcsPayload,
      }).unwrap();

      // Keep the modal and full-screen loading overlay visible until route navigation.
      const navigationAccepted = onContinue(result);
      if (navigationAccepted === false) {
        setIsContinuing(false);
      }
    } catch (error: unknown) {
      const apiMessage = (error as any)?.data?.message;
      const message =
        apiMessage ||
        (error instanceof Error ? error.message : "") ||
        "Failed to update CV allocation. Please try again.";
      setSubmitError(message);
      setIsContinuing(false);
    }
  };

  // Skip bypasses the CV update API, but still locks the page during redirect.
  const handleSkip = () => {
    if (busy) return;

    setSubmitError(null);
    setIsContinuing(true);

    try {
      const navigationAccepted = onContinue([]);
      if (navigationAccepted === false) {
        setIsContinuing(false);
      }
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Unable to continue to payment.",
      );
      setIsContinuing(false);
    }
  };

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <>
      <div
        className="fixed inset-0 flex items-center justify-center bg-[#101828]/70 p-3 backdrop-blur-sm sm:p-5"
        style={{ zIndex: MODAL_Z_INDEX, isolation: "isolate" }}
        role="presentation"
        onMouseDown={(event: ReactMouseEvent<HTMLDivElement>) => {
          if (event.target === event.currentTarget && !busy) onClose();
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="cv-allocation-title"
          className="flex max-h-[94dvh] w-full max-w-[1060px] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_90px_rgba(0,0,0,0.35)]"
        >
          <div className="shrink-0 border-b border-[#E9EDF2] px-5 py-4 sm:px-7 sm:py-5">
            <div className="relative">
              <div className="min-w-0 pr-10 sm:pr-[300px]">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#EAF7EF] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#16845B]">
                    Distributor checkout
                  </span>
                  <span className="text-[10px] font-medium text-[#8A94A3]">
                    Step 2 of 3
                  </span>
                </div>
                <h2
                  id="cv-allocation-title"
                  className="text-[20px] font-semibold tracking-[-0.03em] text-[#17211B] sm:text-[23px]"
                >
                  CV Allocation
                </h2>
                <p className="mt-1 max-w-[720px] text-[12px] leading-5 text-[#68756D]">
                  Review and distribute the CV earned from this order across your
                  eligible TCs. Use the plus/minus controls or enter an amount
                  manually for each TC.
                </p>
              </div>

              <div className="absolute right-0 top-0 hidden items-start gap-2 sm:flex">
                <div className="w-[250px] pt-1">
                  <CheckoutProgress currentStep={1} />
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  aria-label="Close CV allocation"
                  className="shrink-0 rounded-full p-2 text-[#7B8490] transition hover:bg-[#F2F4F7] hover:text-[#1D2939] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                aria-label="Close CV allocation"
                className="absolute right-0 top-0 shrink-0 rounded-full p-2 text-[#7B8490] transition hover:bg-[#F2F4F7] hover:text-[#1D2939] disabled:cursor-not-allowed disabled:opacity-40 sm:hidden"
              >
                <X className="h-5 w-5" />
              </button>
              <div className="mt-4 flex justify-end sm:hidden">
                <div className="w-[250px] max-w-full">
                  <CheckoutProgress currentStep={1} />
                </div>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="rounded-xl border border-[#DDEBE2] bg-[#F5FBF7] p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#668070]">
                  CV available to distribute
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-[28px] font-bold tracking-[-0.04em] text-[#173E2B]">
                    {formatCV(totalCV)}
                  </span>
                  <span className="text-[11px] font-medium text-[#668070]">
                    CV
                  </span>
                </div>
                {preview?.main_ba_id && (
                  <p className="mt-1 text-[10px] text-[#748278]">
                    Main BA ID: {preview.main_ba_id}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:min-w-[270px]">
                <div className="rounded-xl border border-[#E7EAF0] bg-white p-3">
                  <p className="text-[10px] text-[#89919D]">Allocated CV</p>
                  <p className="mt-1 text-[18px] font-semibold tabular-nums text-[#202B23]">
                    {formatCV(allocatedCV)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E7EAF0] bg-white p-3">
                  <p className="text-[10px] text-[#89919D]">Remaining CV</p>
                  <p className="mt-1 text-[18px] font-semibold tabular-nums text-[#16845B]">
                    {formatCV(remainingCV)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 overflow-hidden rounded-xl border border-[#E4E7EC]">
              <div className="hidden grid-cols-[minmax(0,1fr)_minmax(260px,0.9fr)] items-center gap-3 bg-[#F5F6F7] px-4 py-3 text-[10px] font-bold uppercase tracking-[0.08em] text-[#667085] sm:grid sm:px-5">
                <span>TC details</span>
                <span className="text-center">New CV to add</span>
              </div>

              {rows.length > 0 ? (
                <div className="divide-y divide-[#EAECF0]">
                  {rows.map((row) => {
                    const rowMaximum = getRowMaximum(row.target);
                    const amount = toNumber(row.amount);

                    return (
                      <div
                        key={row.target}
                        className="grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(260px,0.9fr)] sm:items-center sm:gap-3 sm:px-5"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#202B23]">
                            {row.label}
                          </p>
                          <p className="mt-0.5 break-all text-[10px] text-[#89919D]">
                            {row.baId}
                            {row.side === 1
                              ? " · Left"
                              : row.side === 2
                                ? " · Right"
                                : ""}
                          </p>
                        </div>

                        <div>
                          <p className="mb-1 text-[10px] text-[#89919D] sm:hidden">
                            New CV to add
                          </p>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => adjustAmount(row.target, "decrease")}
                              disabled={busy || amount <= 0}
                              aria-label={`Decrease ${row.label} allocation`}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#D0D5DD] bg-white text-[#475467] transition hover:border-[#16845B] hover:bg-[#F0F8F3] hover:text-[#16845B] disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              max={rowMaximum}
                              step="0.0001"
                              value={row.amount}
                              disabled={busy}
                              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                                updateAmount(row.target, event.target.value)
                              }
                              aria-label={`CV to add for ${row.label}`}
                              className="h-10 min-w-0 flex-1 rounded-lg border border-[#D0D5DD] bg-white px-3 text-center text-[13px] font-semibold tabular-nums text-[#202B23] outline-none transition focus:border-[#16845B] focus:ring-2 focus:ring-[#16845B]/10 disabled:bg-[#F2F4F7]"
                            />
                            <button
                              type="button"
                              onClick={() => adjustAmount(row.target, "increase")}
                              disabled={
                                busy ||
                                amount >= rowMaximum ||
                                remainingCV <= 0
                              }
                              aria-label={`Increase ${row.label} allocation`}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#16845B] bg-[#16845B] text-white transition hover:bg-[#106B49] disabled:cursor-not-allowed disabled:border-[#D0D5DD] disabled:bg-[#F2F4F7] disabled:text-[#98A2B3]"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-1 text-right text-[9px] text-[#98A2B3]">
                            Maximum for this TC: {formatCV(rowMaximum)} CV
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-start gap-3 p-5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B54708]" />
                  <div>
                    <p className="text-[12px] font-semibold leading-5 text-[#344054]">
                      Your account is not yet placed in the Ignite network.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#E5EAF0] bg-[#F8FAFC] p-3.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#667085]" />
              <p className="text-[10.5px] leading-5 text-[#667085]">
                You can split the available CV between multiple TCs. The combined
                amount across all rows is restricted to the available CV and
                cannot exceed it. Review the allocation carefully before
                continuing to checkout.
              </p>
            </div>

            {hasExceededLimit && (
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#FFF2F0] p-3 text-[11px] text-[#B42318]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Total allocation cannot be greater than {formatCV(totalCV)} CV.
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF2F0] p-3 text-[11px] text-[#B42318]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-3 border-t border-[#E9EDF2] bg-[#FCFCFD] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="h-11 rounded-lg border border-[#D0D5DD] bg-white px-5 text-[12px] font-semibold text-[#475467] transition hover:bg-[#F9FAFB] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Back to cart
            </button>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
              <button
                type="button"
                onClick={handleSkip}
                disabled={busy}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-[#D0D5DD] bg-white px-4 text-[12px] font-semibold text-[#475467] transition hover:border-[#16845B] hover:bg-[#F5FBF7] hover:text-[#16845B] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Skip &amp; Continue to Payment
              </button>
              <div className="text-right">
                <p className="text-[9px] uppercase tracking-[0.1em] text-[#98A2B3]">
                  Total CV allocation
                </p>
                <p className="text-[13px] font-bold tabular-nums text-[#202B23]">
                  {formatCV(allocatedCV)} / {formatCV(totalCV)} CV
                </p>
              </div>
              <button
                type="button"
                onClick={handleContinue}
                disabled={busy || hasExceededLimit || !hasEligibleTargets}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#173E2B] px-5 text-[12px] font-semibold text-white transition hover:bg-[#20543A] disabled:cursor-not-allowed disabled:bg-[#AAB8AF]"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {isUpdatingCV ? "Updating CV..." : "Redirecting to payment..."}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Continue to checkout
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      </div>

      {isContinuing && (
        <div
          className="fixed inset-0 flex items-center justify-center bg-[#101828]/85 px-5 py-8 backdrop-blur-md"
          style={{ zIndex: MODAL_Z_INDEX + 1 }}
          role="status"
          aria-live="assertive"
          aria-label="Redirecting to checkout"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-white p-7 text-center shadow-[0_24px_90px_rgba(0,0,0,0.4)] sm:p-9">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF7EF]">
              <Loader2 className="h-8 w-8 animate-spin text-[#16845B]" />
            </div>
            <h3 className="mt-5 text-[18px] font-semibold text-[#17211B]">
              {isUpdatingCV ? "Updating your CV allocation" : "Preparing your checkout"}
            </h3>
            <p className="mt-2 text-[12px] leading-6 text-[#667085]">
              Please wait while we securely save your selection and redirect you
              to payment. Do not close or refresh this page.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2 rounded-lg bg-[#FFF8E8] px-3 py-2.5 text-[11px] font-medium text-[#946200]">
              <Info className="h-4 w-4 shrink-0" />
              Please keep this page open until redirection is complete.
            </div>
          </div>
        </div>
      )}
    </>,
    document.body,
  );
}
