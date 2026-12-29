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

/* =========================================================
   API TYPES
========================================================= */

export interface IgniteCVAllocation {
  target?: string;
  ba_id?: string;
  extra_tc?: number;
  label?: string;
  extra_tc_label?: string;
  cv?: number | string;
  reason?: string;
  placement_member_id?: number;
  placement_ba_id?: string;
  side?: number;
}

export interface IgniteExtraTc {
  index?: number;
  label?: string;
  placement_member_id?: number;
  placement_ba_id?: string;
  side?: number;
  cv?: number | string;
  allocated_cv?: number | string;
  cv_to_add?: number | string;
  tc_number?: string | number;
  tc?: string | number;
  name?: string;
}

export interface IgniteCVPreview {
  main_ba_id?: string;
  total_cv?: number | string;
  base_product_cv?: number | string;
  allocations?: IgniteCVAllocation[];
  extra_tcs?: IgniteExtraTc[];
  summary?: {
    total_cv?: number | string;
    base_product_cv?: number | string;
    qualify_cv?: number | string;
    extra_tc_count?: number | string;
    nodes?: Record<
      string,
      {
        ba_id?: string;
        cv_allocated?: number | string;
        already_qualified?: boolean;
        needs_cv?: number | string;
      }
    >;
  };
  validations?: Record<string, boolean>;
  blocking?: string[];
}

export interface IgniteCVPreviewError {
  error?: string;
  message?: string;
}

export type IgniteCVPreviewInput =
  | IgniteCVPreview
  | IgniteCVPreviewError
  | null;

export interface BVAllocationSelection {
  target: string;
  extra_tc: number | null;
  cv: string;
  reason: string;
  ba_id?: string;
  placement_member_id?: number;
  placement_ba_id?: string;
  side?: number;
}

interface ExistingTcRow {
  key: string;
  label: string;
  baId: string;
  existingCV: number;
  allocatedCV: number;
  finalCV: number;
  allocationKey: string;
  fallbackNewCV: number;
  minimumNewCV: number;
  isQualified: boolean;
  requiredCV: number;
}

interface BVAllocationModalProps {
  isOpen: boolean;
  preview?: IgniteCVPreviewInput;
  previewError?: string | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onContinue: (allocations: BVAllocationSelection[]) => boolean | void;
}

type CVAllocationRequestItem = { ba_id: string; cv: number };

const MODAL_Z_INDEX = 2147483000;
const EXISTING_TC_KEYS = ["001", "002", "003"] as const;
const CV_EPSILON = 0.0001;
const TC_001_MINIMUM_CV = 300;

/* =========================================================
   HELPERS
========================================================= */

const toNumber = (value: unknown): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

const formatCV = (value: number): string =>
  value.toLocaleString("en-IN", {
    maximumFractionDigits: 4,
  });

const getPreviewError = (
  preview: IgniteCVPreviewInput | undefined,
  explicitError?: string | null
): string | null => {
  if (explicitError?.trim()) return explicitError.trim();
  if (!preview || typeof preview !== "object") return null;

  const errorResponse = preview as IgniteCVPreviewError;

  if (
    typeof errorResponse.error === "string" &&
    errorResponse.error.trim()
  ) {
    return errorResponse.error.trim();
  }

  if (
    typeof errorResponse.message === "string" &&
    errorResponse.message.trim()
  ) {
    return errorResponse.message.trim();
  }

  return null;
};

const getPreviewData = (
  preview: IgniteCVPreviewInput | undefined,
  previewError?: string | null
): IgniteCVPreview | null => {
  if (!preview || previewError?.trim()) return null;
  if (typeof preview !== "object") return null;

  const errorResponse = preview as IgniteCVPreviewError;

  if (
    (typeof errorResponse.error === "string" &&
      errorResponse.error.trim()) ||
    (typeof errorResponse.message === "string" &&
      errorResponse.message.trim())
  ) {
    return null;
  }

  return preview as IgniteCVPreview;
};

const getPreviewTotalCV = (
  preview?: IgniteCVPreview | null
): number => {
  if (!preview) return 0;

  const rawValue =
    preview.total_cv ??
    preview.summary?.total_cv ??
    preview.base_product_cv ??
    preview.summary?.base_product_cv;

  const parsed = Number(rawValue);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const findAllocationForExistingTc = (
  allocations: IgniteCVAllocation[],
  baId?: string
): IgniteCVAllocation | undefined => {
  const normalizedBaId = String(baId ?? "").trim();
  if (!normalizedBaId) return undefined;

  return allocations.find(
    (item) => String(item.ba_id ?? "").trim() === normalizedBaId
  );
};

/* =========================================================
   EXISTING TC ROWS

   Qualified TC-001 receives zero new CV. Otherwise its final minimum is 300.
   Its allocation is included in the order CV total and payload.
========================================================= */

const buildExistingTcRows = (
  preview?: IgniteCVPreview | null
): ExistingTcRow[] => {
  const nodes = preview?.summary?.nodes ?? {};
  const allocations = Array.isArray(preview?.allocations)
    ? preview.allocations
    : [];

  return EXISTING_TC_KEYS.map((key) => {
    const node = nodes[key];

    const baId = String(
      node?.ba_id ?? (key === "001" ? preview?.main_ba_id : "") ?? ""
    ).trim();

    const allocation = findAllocationForExistingTc(allocations, baId);
    const existingCV = toNumber(node?.cv_allocated);
    const allocationCV = toNumber(allocation?.cv);

    const isQualified = node?.already_qualified === true;
    const locked = key === "001" && isQualified;
    const minimumNewCV =
      key === "001" && !locked
        ? Math.max(0, TC_001_MINIMUM_CV - existingCV)
        : 0;

    const fallbackNewCV = locked ? 0 : Math.max(minimumNewCV, allocationCV);

    return {
      key,
      label: `TC-${key}`,
      baId: baId || "—",
      existingCV,
      allocatedCV: fallbackNewCV,
      finalCV: existingCV + fallbackNewCV,
      allocationKey: `ba:${baId || key}`,
      fallbackNewCV,
      minimumNewCV,
      isQualified,
      requiredCV: locked ? 0 :
        key === "001"
          ? Math.max(TC_001_MINIMUM_CV, toNumber(node?.needs_cv))
          : toNumber(node?.needs_cv),
    };
  });
};

/* =========================================================
   INITIAL AMOUNTS

   Only TC-001, TC-002 and TC-003 participate in allocation.
   Qualified TC-001 receives zero. The CV left after TC-001 is
   divided equally between TC-002 and TC-003 (Distributor CV).
========================================================= */

const getInitialAmounts = (
  existingRows: ExistingTcRow[],
  totalCV: number
): Record<string, string> => {
  const initial: Record<string, string> = {};
  const tc001 = existingRows.find((row) => row.key === "001");

  const tc001Amount = tc001
    ? Math.max(tc001.minimumNewCV, tc001.fallbackNewCV)
    : 0;

  const safeTc001 = Math.min(tc001Amount, Math.max(0, totalCV));
  const remainingAfterTc001 = Math.max(0, totalCV - safeTc001);

  // Split the remaining order CV 50/50. Keep the second half as
  // the exact remainder so decimal CV values still balance perfectly.
  const tc002Amount =
    Math.round((remainingAfterTc001 / 2) * 10000) / 10000;
  const tc003Amount = Math.max(
    0,
    remainingAfterTc001 - tc002Amount
  );

  existingRows.forEach((row) => {
    let amount = row.fallbackNewCV;

    if (row.key === "001") amount = safeTc001;
    if (row.key === "002") amount = tc002Amount;
    if (row.key === "003") amount = tc003Amount;

    initial[row.allocationKey] = String(amount);
  });

  return initial;
};

/* =========================================================
   COMPONENT
========================================================= */

export default function BVAllocationModal({
  isOpen,
  preview,
  previewError,
  isSubmitting = false,
  onClose,
  onContinue,
}: BVAllocationModalProps) {
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isContinuing, setIsContinuing] = useState(false);
  const [errorModalDismissed, setErrorModalDismissed] = useState(false);

  const [updateCVAllocation, { isLoading: isUpdatingCV }] =
    useUpdateCVAllocationMutation();

  /* =======================================================
     PREVIEW ERROR / INVALID CV HANDLING
  ======================================================= */

  const previewErrorText = getPreviewError(preview, previewError);
  const previewData = getPreviewData(preview, previewError);
  const totalCV = getPreviewTotalCV(previewData);

  const previewUnavailable =
    Boolean(previewErrorText) ||
    !previewData ||
    !Number.isFinite(totalCV) ||
    totalCV <= 0;

  const unavailableMessage =
    previewErrorText ||
    (!previewData
      ? "CV preview is not available for this checkout."
      : "The checkout summary did not return a valid available CV value.");

  const unavailableKey = previewErrorText
    ? previewErrorText
    : previewData && previewUnavailable
      ? "invalid-cv"
      : "";

  useEffect(() => {
    if (unavailableKey) setErrorModalDismissed(false);
  }, [unavailableKey]);

  const modalIsOpen =
    isOpen || (Boolean(unavailableKey) && !errorModalDismissed);

  const busy = isSubmitting || isUpdatingCV || isContinuing;

  const handleClose = () => {
    if (busy) return;
    if (unavailableKey) setErrorModalDismissed(true);
    onClose();
  };

  /* =======================================================
     PREVIEW DATA
  ======================================================= */

  const existingTcRows = useMemo(
    () => buildExistingTcRows(previewData),
    [previewData]
  );

  /* =======================================================
     INITIALISE ALLOCATION VALUES
  ======================================================= */

  useEffect(() => {
    if (!modalIsOpen || previewUnavailable) return;

    const initialExistingRows = buildExistingTcRows(previewData);

    setAmounts(getInitialAmounts(initialExistingRows, totalCV));
    setSubmitError(null);
  }, [modalIsOpen, previewUnavailable, previewData, totalCV]);

  /* =======================================================
     BODY SCROLL + ESCAPE
  ======================================================= */

  useEffect(() => {
    if (!modalIsOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) handleClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [modalIsOpen, busy, onClose, unavailableKey]);

  /* =======================================================
     BEFORE UNLOAD
  ======================================================= */

  useEffect(() => {
    if (!modalIsOpen || !isContinuing) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [modalIsOpen, isContinuing]);

  /* =======================================================
     CV AMOUNT HELPERS
  ======================================================= */

  const tc001Row = existingTcRows.find((row) => row.key === "001");
  const lockedKey = tc001Row?.isQualified ? tc001Row.allocationKey : null;

  const getAmount = (key: string, fallback: number): number =>
    key === lockedKey ? 0 : toNumber(amounts[key] ?? fallback);

  // All new CV allocations, including TC-001, consume the order CV.
  const editableAllocationRows = useMemo(
    () =>
      existingTcRows.map((row) => ({
        allocationKey: row.allocationKey,
        fallbackCV: row.fallbackNewCV,
        minimumCV: row.minimumNewCV,
      })),
    [existingTcRows]
  );

  const allocatedCV = useMemo(
    () =>
      editableAllocationRows.reduce(
        (sum, row) =>
          sum + getAmount(row.allocationKey, row.fallbackCV),
        0
      ),
    [editableAllocationRows, amounts]
  );

  const remainingCV = totalCV - allocatedCV;
  const exceedsTotal = allocatedCV > totalCV + CV_EPSILON;

  const allocationBalanced =
    Math.abs(remainingCV) <= CV_EPSILON && !exceedsTotal;

  /* =======================================================
     BACKEND VALIDATIONS
  ======================================================= */

  const blockingMessages = Array.isArray(previewData?.blocking)
    ? previewData.blocking.filter(
        (message): message is string => Boolean(message)
      )
    : [];

  const validationEntries = Object.entries(
    previewData?.validations ?? {}
  );

  const validationsPassed = validationEntries.every(
    ([, value]) => value === true
  );

  const failedValidations = validationEntries
    .filter(([, value]) => value !== true)
    .map(([key]) => key);

  /* =======================================================
     TC-001 VALIDATION
  ======================================================= */

  const tc001FinalCV = tc001Row
    ? tc001Row.existingCV +
      getAmount(tc001Row.allocationKey, tc001Row.fallbackNewCV)
    : 0;

  const tc001MinimumSatisfied =
    tc001Row?.isQualified === true ||
    tc001FinalCV >= TC_001_MINIMUM_CV - CV_EPSILON;

  /* =======================================================
     CAN CONTINUE VALIDATION
  ======================================================= */

  const canContinue =
    !previewUnavailable &&
    Boolean(previewData) &&
    allocationBalanced &&
    tc001MinimumSatisfied &&
    validationsPassed &&
    blockingMessages.length === 0;

  /* =======================================================
     MAXIMUM CV FOR A ROW
  ======================================================= */

  const getMinimumForRow = (allocationKey: string): number =>
    editableAllocationRows.find(
      (row) => row.allocationKey === allocationKey
    )?.minimumCV ?? 0;

  const getMaximumForRow = (allocationKey: string): number => {
    if (allocationKey === lockedKey) return 0;
    const otherTotal = editableAllocationRows.reduce((sum, row) => {
      if (row.allocationKey === allocationKey || row.allocationKey === lockedKey) return sum;
      return sum + getAmount(row.allocationKey, row.fallbackCV);
    }, 0);

    const available = Math.max(0, totalCV - otherTotal);
    return Math.max(getMinimumForRow(allocationKey), available);
  };

  /* =======================================================
     UPDATE CV AMOUNT
  ======================================================= */

  const updateAmount = (
    allocationKey: string,
    rawValue: string
  ) => {
    if (allocationKey === lockedKey) return;
    setAmounts((current) => {
      if (rawValue.trim() === "") {
        return {
          ...current,
          [allocationKey]: "",
        };
      }

      const parsed = Number(rawValue);
      if (!Number.isFinite(parsed)) return current;

      const minimum = getMinimumForRow(allocationKey);

      const otherTotal = editableAllocationRows.reduce((sum, row) => {
        if (row.allocationKey === allocationKey || row.allocationKey === lockedKey) return sum;
        return (
          sum +
          toNumber(current[row.allocationKey] ?? row.fallbackCV)
        );
      }, 0);

      const availableForRow = Math.max(0, totalCV - otherTotal);
      const maximum = Math.max(minimum, availableForRow);
      const safeValue = Math.max(minimum, Math.min(parsed, maximum));

      return {
        ...current,
        [allocationKey]: String(
          Math.round(safeValue * 10000) / 10000
        ),
      };
    });
  };

  /* =======================================================
     PLUS / MINUS
  ======================================================= */

  const adjustAmount = (
    allocationKey: string,
    fallback: number,
    direction: "increase" | "decrease"
  ) => {
    const currentAmount = getAmount(allocationKey, fallback);
    const minimum = getMinimumForRow(allocationKey);
    const maximum = getMaximumForRow(allocationKey);

    const nextAmount =
      direction === "increase"
        ? Math.min(maximum, currentAmount + 1)
        : Math.max(minimum, currentAmount - 1);

    updateAmount(allocationKey, String(nextAmount));
  };

  /* =======================================================
     BUILD API PAYLOAD

     Only TC-001, TC-002 and TC-003 are sent to the API.
     TC-002 and TC-003 receive the equal split configured above;
     TC-003 is displayed as Distributor CV.
  ======================================================= */

  const buildRequestPayload = () => {
    const allocations: CVAllocationRequestItem[] = [];

    existingTcRows.forEach((row) => {
      const cv = getAmount(row.allocationKey, row.fallbackNewCV);

      if (!row.baId || row.baId === "—") {
        throw new Error(
          `BA ID is missing for ${row.label}. Refresh checkout summary.`
        );
      }

      if (
        row.key === "001" && !row.isQualified &&
        row.existingCV + cv < TC_001_MINIMUM_CV - CV_EPSILON
      ) {
        throw new Error("TC-001 must have a minimum of 300 CV.");
      }

      allocations.push({
        ba_id: row.baId,
        cv,
      });
    });

    return {
      allocations,
      extra_tcs: [],
    };
  };

  /* =======================================================
     CALLBACK SNAPSHOT
  ======================================================= */

  const buildCallbackSnapshot = (
    payload: ReturnType<typeof buildRequestPayload>
  ): BVAllocationSelection[] =>
    payload.allocations.map((item) => ({
      target: item.ba_id,
      extra_tc: null,
      cv: item.cv.toFixed(4),
      reason: "manual",
      ba_id: item.ba_id,
    }));

  /* =======================================================
     CONTINUE WITH CV ALLOCATION
  ======================================================= */

  const handleContinue = async () => {
    if (busy || !canContinue) return;

    try {
      setSubmitError(null);
      const payload = buildRequestPayload();
      setIsContinuing(true);

      const response = await updateCVAllocation(
        payload as any
      ).unwrap();

      if (response?.success === false) {
        throw new Error(
          response.message || "CV allocation could not be updated."
        );
      }

      const snapshot = buildCallbackSnapshot(payload);
      if (!snapshot.length) {
        throw new Error(
          "CV allocation response is empty. Please refresh and try again."
        );
      }

      const accepted = onContinue(snapshot);
      if (accepted === false) {
        setIsContinuing(false);
        return;
      }

      setErrorModalDismissed(true);
      setIsContinuing(false);
    } catch (error: unknown) {
      const apiError = error as {
        data?: { message?: string; error?: string };
        message?: string;
      };

      setSubmitError(
        apiError?.data?.message ||
          apiError?.data?.error ||
          apiError?.message ||
          (error instanceof Error ? error.message : "") ||
          "Failed to update CV allocation. Please try again."
      );

      setIsContinuing(false);
    }
  };

  /* =======================================================
     RENDER
  ======================================================= */

  if (!modalIsOpen || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <>
      <div
        className="fixed inset-0 flex items-center justify-center bg-[#101828]/70 p-3 backdrop-blur-sm sm:p-5"
        style={{
          zIndex: MODAL_Z_INDEX,
          isolation: "isolate",
        }}
        role="presentation"
        onMouseDown={(event: ReactMouseEvent<HTMLDivElement>) => {
          if (
            event.target === event.currentTarget &&
            !busy
          ) {
            handleClose();
          }
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="cv-allocation-title"
          className="flex max-h-[94dvh] w-full max-w-[1000px] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_90px_rgba(0,0,0,0.35)]"
        >
          {/* HEADER */}
          <div className="shrink-0 border-b border-[#E9EDF2] px-5 py-4 sm:px-6">
            <div className="relative">
              <div className="min-w-0 pr-10 sm:pr-[285px]">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#EAF7EF] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[#16845B]">
                    Distributor checkout
                  </span>
                  <span className="text-[10px] font-medium text-[#8A94A3]">
                    Step 2 of 3
                  </span>
                </div>

                <h2
                  id="cv-allocation-title"
                  className="text-[20px] font-semibold tracking-[-0.03em] text-[#17211B]"
                >
                  CV Allocation
                </h2>

                <p className="mt-1 max-w-[520px] text-[11px] leading-5 text-[#68756D]">
                  {tc001Row?.isQualified
                    ? "TC-001 is already qualified. Allocate all order CV to TC-002 and TC-003."
                    : "TC-001 requires a final balance of at least 300 CV. Allocate the rest to TC-002 and TC-003."}
                </p>
              </div>

              <div className="absolute right-0 top-0 hidden items-start gap-2 sm:flex">
                <div className="w-[235px] pt-1">
                  <CheckoutProgress currentStep={1} />
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={busy}
                  aria-label="Close CV allocation"
                  className="shrink-0 rounded-full p-2 text-[#7B8490] transition hover:bg-[#F2F4F7] hover:text-[#1D2939] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleClose}
                disabled={busy}
                aria-label="Close CV allocation"
                className="absolute right-0 top-0 shrink-0 rounded-full p-2 text-[#7B8490] transition hover:bg-[#F2F4F7] hover:text-[#1D2939] disabled:cursor-not-allowed disabled:opacity-40 sm:hidden"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="mt-3 flex justify-end sm:hidden">
                <div className="w-[235px] max-w-full">
                  <CheckoutProgress currentStep={1} />
                </div>
              </div>
            </div>
          </div>

          {/* BODY */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {previewUnavailable ? (
              <div className="rounded-xl border border-[#F2D6A0] bg-[#FFFBF2] p-5 sm:p-7">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF0D3]">
                  <AlertTriangle className="h-6 w-6 text-[#B7791F]" />
                </div>

                <div className="mt-4 text-center">
                  <h3 className="text-[16px] font-semibold text-[#344054]">
                    CV Preview Unavailable
                  </h3>
                  <p className="mx-auto mt-2 max-w-[560px] text-[12px] leading-6 text-[#667085]">
                    We could not retrieve a valid CV allocation preview.
                    CV allocation is mandatory for this distributor
                    checkout. Please resolve the preview issue before
                    placing your order.
                  </p>
                </div>

                <div className="mt-5 rounded-lg border border-[#F2D6A0] bg-white p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#946200]">
                    Preview information
                  </p>
                  <p className="mt-1 break-words text-[11px] leading-5 text-[#667085]">
                    {unavailableMessage}
                  </p>
                </div>

                <div className="mt-5 flex items-start gap-2 rounded-lg bg-[#FFF8E8] p-3">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#946200]" />
                  <p className="text-[11px] leading-5 text-[#946200]">
                    CV allocation is compulsory. Closing this popup will
                    not allow you to place the order. Resolve the preview
                    issue and complete CV allocation first.
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* MANUAL CV ALLOCATION CARD */}
                <div className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
                  <div className="border-b border-[#EAECF0] px-4 py-4 sm:px-5">
                    <h3 className="text-[12px] font-semibold text-[#202B23]">
                      Manual CV allocation
                    </h3>
                    <p className="mt-1 text-[10px] text-[#667085]">
                      Main BA: {previewData?.main_ba_id || "—"}
                    </p>

                    <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-5">
                      <div>
                        <p className="text-[10px] text-[#667085]">Order CV</p>
                        <p className="mt-1 text-[19px] font-bold tabular-nums text-[#202B23] sm:text-[22px]">
                          {formatCV(totalCV)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#667085]">Allocated CV</p>
                        <p className="mt-1 text-[19px] font-bold tabular-nums text-[#202B23] sm:text-[22px]">
                          {formatCV(allocatedCV)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#667085]">Remaining CV</p>
                        <p
                          className={`mt-1 text-[19px] font-bold tabular-nums sm:text-[22px] ${
                            allocationBalanced
                              ? "text-[#16845B]"
                              : remainingCV < 0
                                ? "text-[#B42318]"
                                : "text-[#D97706]"
                          }`}
                        >
                          {formatCV(remainingCV)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* EXISTING TRACKING CENTRES */}
                  <div className="divide-y divide-[#EAECF0] px-4 sm:px-5">
                    {existingTcRows.map((row) => {
                      const newCV = getAmount(
                        row.allocationKey,
                        row.fallbackNewCV
                      );
                      const maximum = getMaximumForRow(row.allocationKey);
                      const minimum = row.minimumNewCV;
                      const finalCV = row.existingCV + newCV;
                      const isTc001 = row.key === "001";
                      const locked = row.allocationKey === lockedKey;

                      return (
                        <div
                          key={row.key}
                          className="flex min-h-[72px] items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-[11px] font-semibold text-[#202B23]">
                                {row.label}
                              </p>
                              {isTc001 && !locked && (
                                <span className="rounded-full bg-[#EAF7EF] px-1.5 py-0.5 text-[8px] font-bold text-[#16845B]">
                                  Minimum 300 CV
                                </span>
                              )}
                              
                            </div>

                            <p className="mt-0.5 break-all text-[10px] text-[#667085]">
                              {row.isQualified ? "Qualified" : "Not qualified"}
                              {" · Existing "}
                              {formatCV(row.existingCV)} CV
                            </p>

                            <p className="mt-1 text-[9px] text-[#667085]">
                              Final CV:{" "}
                              <span
                                className={`font-semibold ${
                                  isTc001 && !locked && finalCV < TC_001_MINIMUM_CV
                                    ? "text-[#B42318]"
                                    : "text-[#344054]"
                                }`}
                              >
                                {formatCV(finalCV)}
                              </span>
                            </p>

                            {isTc001 && !locked && (
                              <p className="mt-1 text-[9px] font-medium text-[#16845B]">
                                Minimum required: 300 CV. You can allocate more.
                              </p>
                            )}

                            {!isTc001 &&
                              !row.isQualified &&
                              row.requiredCV > 0 && (
                                <p className="mt-1 text-[9px] text-[#98A2B3]">
                                  Required qualification CV: {formatCV(row.requiredCV)}
                                </p>
                              )}
                          </div>

                          <div className="flex w-[160px] shrink-0 items-center gap-2 sm:w-[176px]">
                            <button
                              type="button"
                              onClick={() =>
                                adjustAmount(
                                  row.allocationKey,
                                  row.fallbackNewCV,
                                  "decrease"
                                )
                              }
                              disabled={
                                busy || locked ||
                                newCV <= minimum + CV_EPSILON
                              }
                              aria-label={`Decrease ${row.label} CV`}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C9D2CC] bg-[#F9FBF9] text-[#344054] shadow-sm transition hover:border-[#16845B] hover:bg-[#EAF7EF] hover:text-[#16845B] disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              <Minus className="h-4 w-4" />
                            </button>

                            <input
                              type="number"
                              inputMode="decimal"
                              min={minimum}
                              max={maximum}
                              step="0.0001"
                              value={
                                locked ? "0" : amounts[row.allocationKey] ??
                                String(row.fallbackNewCV)
                              }
                              disabled={busy || locked}
                              onChange={(
                                event: ChangeEvent<HTMLInputElement>
                              ) =>
                                updateAmount(
                                  row.allocationKey,
                                  event.target.value
                                )
                              }
                              aria-label={`New CV for ${row.label}`}
                              className="h-9 min-w-0 w-full rounded-full border border-[#D0D5DD] bg-white px-2 text-center text-[12px] font-semibold tabular-nums text-[#202B23] outline-none transition focus:border-[#16845B] focus:ring-2 focus:ring-[#16845B]/10 disabled:bg-[#F2F4F7]"
                            />

                            <button
                              type="button"
                              onClick={() =>
                                adjustAmount(
                                  row.allocationKey,
                                  row.fallbackNewCV,
                                  "increase"
                                )
                              }
                              disabled={
                                busy || locked ||
                                newCV >= maximum - CV_EPSILON ||
                                remainingCV <= CV_EPSILON
                              }
                              aria-label={`Increase ${row.label} CV`}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C9D2CC] bg-[#F9FBF9] text-[#344054] shadow-sm transition hover:border-[#16845B] hover:bg-[#EAF7EF] hover:text-[#16845B] disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* TOTAL ALLOCATION STATUS */}
                  <div className="border-t border-[#EAECF0] px-4 py-3 sm:px-5">
                    {allocationBalanced ? (
                      <p className="flex items-center gap-1.5 text-[10px] font-semibold text-[#16845B]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Total CV matches order CV
                      </p>
                    ) : (
                      <p className="flex items-center gap-1.5 text-[10px] font-semibold text-[#A15C00]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {remainingCV > 0
                          ? `Allocate remaining ${formatCV(remainingCV)} CV`
                          : `Reduce allocation by ${formatCV(Math.abs(remainingCV))} CV`}
                      </p>
                    )}
                  </div>
                </div>

                {/* VALIDATION MESSAGES */}
                {!tc001MinimumSatisfied && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF2F0] p-3 text-[10px] text-[#B42318]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>TC-001 must have at least 300 CV.</span>
                  </div>
                )}

                {exceedsTotal && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2 rounded-lg bg-[#FFF2F0] p-3 text-[10px] text-[#B42318]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Total allocation cannot exceed available CV ({formatCV(totalCV)} CV).
                      Adjust TC-002 or TC-003 to balance the allocation.
                    </span>
                  </div>
                )}

                {!allocationBalanced && !exceedsTotal && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF8E8] p-3 text-[10px] text-[#946200]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Allocate the remaining {formatCV(Math.max(0, remainingCV))} CV before continuing.
                    </span>
                  </div>
                )}

                {blockingMessages.length > 0 && (
                  <div className="mt-4 rounded-xl border border-[#F2B8AF] bg-[#FFF5F2] p-3.5">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B42318]" />
                      <div>
                        <p className="text-[11px] font-semibold text-[#8F3023]">
                          CV allocation cannot continue
                        </p>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-[10px] text-[#8F3023]">
                          {blockingMessages.map((message, index) => (
                            <li key={`${message}-${index}`}>{message}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                {failedValidations.length > 0 && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF8E8] p-3 text-[10px] text-[#946200]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Backend validations pending: {failedValidations.join(", ")}
                    </span>
                  </div>
                )}
              </>
            )}

            {/* SUBMIT ERROR */}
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

          {/* FOOTER */}
          <div className="flex shrink-0 flex-col-reverse gap-3 border-t border-[#E9EDF2] bg-[#FCFCFD] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <button
              type="button"
              onClick={handleClose}
              disabled={busy}
              className="h-10 rounded-lg border border-[#D0D5DD] bg-white px-5 text-[11px] font-semibold text-[#475467] transition hover:bg-[#F9FAFB] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Close
            </button>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
              {!previewUnavailable && (
                <div className="text-right">
                  <p className="text-[9px] uppercase tracking-[0.1em] text-[#98A2B3]">
                    Total CV allocation
                  </p>
                  <p className="text-[12px] font-bold tabular-nums text-[#202B23]">
                    {formatCV(allocatedCV)} / {formatCV(totalCV)} CV
                  </p>
                </div>
              )}

              {!previewUnavailable && (
                <button
                  type="button"
                  onClick={handleContinue}
                  disabled={busy || !canContinue}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#173E2B] px-5 text-[11px] font-semibold text-white transition hover:bg-[#20543A] disabled:cursor-not-allowed disabled:bg-[#AAB8AF]"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {isUpdatingCV ? "Updating CV..." : "Saving allocation..."}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Save CV & Continue
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* FULL-SCREEN ALLOCATION LOADER */}
      {isContinuing && (
        <div
          className="fixed inset-0 flex items-center justify-center bg-[#101828]/85 px-5 py-8 backdrop-blur-md"
          style={{ zIndex: MODAL_Z_INDEX + 1 }}
          role="status"
          aria-live="assertive"
          aria-label="Updating CV allocation"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-white p-7 text-center shadow-[0_24px_90px_rgba(0,0,0,0.4)] sm:p-9">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF7EF]">
              <Loader2 className="h-8 w-8 animate-spin text-[#16845B]" />
            </div>

            <h3 className="mt-5 text-[18px] font-semibold text-[#17211B]">
              Updating your CV allocation
            </h3>

            <p className="mt-2 text-[12px] leading-6 text-[#667085]">
              Please wait while we securely save your CV allocation.
            </p>

            <div className="mt-5 flex items-center justify-center gap-2 rounded-lg bg-[#FFF8E8] px-3 py-2.5 text-[11px] font-medium text-[#946200]">
              <Info className="h-4 w-4 shrink-0" />
              Please keep this page open until the allocation is saved.
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}
