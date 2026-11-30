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

/** Data passed back to CartPage for its existing session-storage flow. */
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
  allocationKey: string;
  fallbackNewCV: number;
  isQualified: boolean;
  requiredCV: number;
}

interface ExtraTcRow {
  target: string;
  index: number;
  label: string;
  baId: string;
  placementMemberId?: number;
  side?: number;
  allocationKey: string;
  fallbackCV: number;
}

interface PlacementOption {
  key: string;
  memberId: number;
  baId: string;
}

interface BVAllocationModalProps {
  isOpen: boolean;
  preview?: IgniteCVPreview | null;
  isSubmitting?: boolean;
  onClose: () => void;
  /** Return false only when CartPage rejects navigation. */
  onContinue: (allocations: BVAllocationSelection[]) => boolean | void;
}

const MODAL_Z_INDEX = 2147483000;
const EXISTING_TC_KEYS = ["001", "002", "003"] as const;
const EXTRA_TC_TARGET_PREFIX = "extra_tc:";
const CV_EPSILON = 0.0001;

/* =========================================================
   HELPERS
========================================================= */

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

const getExtraTcIndexFromTarget = (target: unknown): number | null => {
  const match = String(target ?? "").trim().match(/^extra_tc:(\d+)$/i);
  return match ? Number(match[1]) : null;
};

const getAllocationExtraIndex = (item: IgniteCVAllocation): number | null => {
  if (item.extra_tc !== undefined && item.extra_tc !== null) {
    const index = Number(item.extra_tc);
    return Number.isInteger(index) && index >= 0 ? index : null;
  }
  return getExtraTcIndexFromTarget(item.target);
};

const getExistingBaId = (
  allocation: IgniteCVAllocation,
  nodes: NonNullable<IgniteCVPreview["summary"]>["nodes"],
): string => {
  const direct = String(allocation.ba_id ?? "").trim();
  if (direct) return direct;

  const target = String(allocation.target ?? "").trim();
  if (!target || getExtraTcIndexFromTarget(target) !== null) return "";

  for (const key of EXISTING_TC_KEYS) {
    const nodeBaId = String(nodes?.[key]?.ba_id ?? "").trim();
    const normalized = target.toLowerCase();
    if (
      target === key ||
      normalized === `tc-${key}`.toLowerCase() ||
      normalized === `tc ${key}`.toLowerCase() ||
      normalized === `tc:${key}`.toLowerCase() ||
      (nodeBaId && target === nodeBaId)
    ) {
      return nodeBaId;
    }
  }

  // Some summary versions return the BA ID itself in target.
  return /^AIA[A-Z0-9-]+$/i.test(target) ? target : "";
};

const getAllocationKey = (
  allocation: IgniteCVAllocation,
  index: number,
  nodes: NonNullable<IgniteCVPreview["summary"]>["nodes"],
): string => {
  const extraIndex = getAllocationExtraIndex(allocation);
  if (extraIndex !== null) return `extra:${extraIndex}`;

  const baId = getExistingBaId(allocation, nodes);
  if (baId) return `ba:${baId}`;

  return `allocation:${String(allocation.target ?? index)}`;
};

const getAllocationForExtraTc = (
  allocations: IgniteCVAllocation[],
  index: number,
): IgniteCVAllocation | undefined =>
  allocations.find((item) => getAllocationExtraIndex(item) === index);

const getAllocationForExistingTc = (
  allocations: IgniteCVAllocation[],
  tcKey: string,
  baId?: string,
): IgniteCVAllocation | undefined => {
  return allocations.find((item) => {
    if (getAllocationExtraIndex(item) !== null) return false;

    const target = String(item.target ?? "").trim();
    const targetLower = target.toLowerCase();
    const nodeBaId = String(item.ba_id ?? "").trim();

    return (
      (baId && (nodeBaId === baId || target === baId)) ||
      nodeBaId === tcKey ||
      target === tcKey ||
      targetLower === `tc-${tcKey}`.toLowerCase() ||
      targetLower === `tc ${tcKey}`.toLowerCase() ||
      targetLower === `tc:${tcKey}`.toLowerCase()
    );
  });
};

const buildInitialAmounts = (
  preview?: IgniteCVPreview | null,
): Record<string, string> => {
  const result: Record<string, string> = {};
  const nodes = preview?.summary?.nodes;
  const allocations = Array.isArray(preview?.allocations)
    ? preview.allocations
    : [];

  allocations.forEach((item, index) => {
    result[getAllocationKey(item, index, nodes)] = String(toNumber(item.cv));
  });

  // Extra-TC CV is only a display fallback when no allocations entry exists.
  // It is NOT added again to the allocated-CV total.
  (preview?.extra_tcs ?? []).forEach((tc, arrayIndex) => {
    const index =
      tc.index !== undefined && Number.isInteger(Number(tc.index))
        ? Number(tc.index)
        : arrayIndex;
    const key = `extra:${index}`;
    if (result[key] === undefined) {
      result[key] = String(
        toNumber(tc.cv ?? tc.allocated_cv ?? tc.cv_to_add),
      );
    }
  });

  return result;
};

const buildExistingTcRows = (
  preview?: IgniteCVPreview | null,
): ExistingTcRow[] => {
  const nodes = preview?.summary?.nodes ?? {};
  const allocations = Array.isArray(preview?.allocations)
    ? preview.allocations
    : [];

  return EXISTING_TC_KEYS.map((key) => {
    const node = nodes[key];
    const baId = String(node?.ba_id ?? "—");
    const allocation = getAllocationForExistingTc(
      allocations,
      key,
      node?.ba_id,
    );
    const allocationIndex = allocation ? allocations.indexOf(allocation) : -1;

    return {
      key,
      label: `TC ${key}`,
      baId,
      existingCV: toNumber(node?.cv_allocated),
      allocationKey: allocation
        ? getAllocationKey(allocation, allocationIndex, nodes)
        : `ba:${baId}`,
      fallbackNewCV: toNumber(allocation?.cv),
      isQualified: node?.already_qualified === true,
      requiredCV: toNumber(node?.needs_cv),
    };
  });
};

const buildExtraTcRows = (
  preview?: IgniteCVPreview | null,
): ExtraTcRow[] => {
  const extraTcs = Array.isArray(preview?.extra_tcs) ? preview.extra_tcs : [];
  const allocations = Array.isArray(preview?.allocations)
    ? preview.allocations
    : [];

  return extraTcs.map((tc, arrayIndex) => {
    const index =
      tc.index !== undefined && Number.isInteger(Number(tc.index))
        ? Number(tc.index)
        : arrayIndex;
    const matchingAllocation = getAllocationForExtraTc(allocations, index);
    const label =
      normalizeTcLabel(tc.label) ??
      normalizeTcLabel(matchingAllocation?.label) ??
      normalizeTcLabel(matchingAllocation?.extra_tc_label) ??
      normalizeTcLabel(tc.tc_number) ??
      normalizeTcLabel(tc.tc) ??
      normalizeTcLabel(tc.name) ??
      `TC ${String(index + 4).padStart(3, "0")}`;

    return {
      target: `${EXTRA_TC_TARGET_PREFIX}${index}`,
      index,
      label,
      baId: String(
        tc.placement_ba_id ?? matchingAllocation?.placement_ba_id ?? "—",
      ),
      placementMemberId:
        tc.placement_member_id ?? matchingAllocation?.placement_member_id,
      side: tc.side ?? matchingAllocation?.side,
      allocationKey: `extra:${index}`,
      fallbackCV: toNumber(
        matchingAllocation?.cv ?? tc.cv ?? tc.allocated_cv ?? tc.cv_to_add,
      ),
    };
  });
};

const buildPlacementOptions = (
  preview?: IgniteCVPreview | null,
): PlacementOption[] => {
  const extraTcs = Array.isArray(preview?.extra_tcs) ? preview.extra_tcs : [];
  const unique = new Map<string, PlacementOption>();

  extraTcs.forEach((tc) => {
    const memberId = Number(tc.placement_member_id);
    const baId = String(tc.placement_ba_id ?? "").trim();
    if (!Number.isInteger(memberId) || memberId <= 0 || !baId) return;

    const key = `${memberId}::${baId}`;
    if (!unique.has(key)) unique.set(key, { key, memberId, baId });
  });

  return Array.from(unique.values());
};

/* =========================================================
   COMPONENT
========================================================= */

export default function BVAllocationModal({
  isOpen,
  preview,
  isSubmitting = false,
  onClose,
  onContinue,
}: BVAllocationModalProps) {
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [extraTcRows, setExtraTcRows] = useState<ExtraTcRow[]>([]);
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

  const allocations = useMemo(
    () => (Array.isArray(preview?.allocations) ? preview.allocations : []),
    [preview],
  );

  const existingTcRows = useMemo(
    () => buildExistingTcRows(preview),
    [preview],
  );

  const placementOptions = useMemo(
    () => buildPlacementOptions(preview),
    [preview],
  );

  const extraTcCount = toNumber(
    preview?.summary?.extra_tc_count ?? preview?.extra_tcs?.length ?? 0,
  );
  const hasExtraTc = extraTcCount > 0;

  useEffect(() => {
    if (!isOpen) {
      setIsContinuing(false);
      return;
    }

    setAmounts(buildInitialAmounts(preview));
    setExtraTcRows(buildExtraTcRows(preview));
    setSubmitError(null);
    setIsContinuing(false);
  }, [isOpen, preview]);

  // Lock background scrolling and allow Escape only while the modal is idle.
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

  // Warn before a user refreshes/closes the tab while saving or redirecting.
  useEffect(() => {
    if (!isOpen || !isContinuing) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isOpen, isContinuing]);

  const getAmount = (key: string, fallback: number): number =>
    toNumber(amounts[key] ?? fallback);

  // Allocated CV is calculated ONLY from preview.allocations[].cv.
  // extra_tcs[].cv is a display fallback and is never added a second time.
  const allocatedCV = useMemo(
    () =>
      allocations.reduce((sum, item, index) => {
        const key = getAllocationKey(item, index, preview?.summary?.nodes);
        return sum + getAmount(key, toNumber(item.cv));
      }, 0),
    [allocations, amounts, preview?.summary?.nodes],
  );

  const remainingCV = totalCV - allocatedCV;
  const allocationBalanced =
    Math.abs(allocatedCV - totalCV) <= CV_EPSILON &&
    Math.abs(remainingCV) <= CV_EPSILON;

  const blockingMessages = Array.isArray(preview?.blocking)
    ? preview.blocking.filter((message): message is string => Boolean(message))
    : [];
  const validationEntries = Object.entries(preview?.validations ?? {});
  const validationsPassed = validationEntries.every(
    ([, value]) => value === true,
  );
  const failedValidations = validationEntries
    .filter(([, value]) => value !== true)
    .map(([key]) => key);

  const placementComplete =
    !hasExtraTc ||
    (extraTcRows.length === extraTcCount &&
      extraTcRows.every(
        (row) =>
          Number.isInteger(Number(row.placementMemberId)) &&
          Number(row.placementMemberId) > 0 &&
          Boolean(row.baId && row.baId !== "—") &&
          (row.side === 1 || row.side === 2),
      ));

  const canContinue =
    Boolean(preview) &&
    allocationBalanced &&
    validationsPassed &&
    blockingMessages.length === 0 &&
    placementComplete;

  const qualificationCV = toNumber(preview?.summary?.qualify_cv);
  const cvPerExtraTc = toNumber(
    preview?.summary?.base_product_cv ?? preview?.base_product_cv,
  );

  const getCurrentTotalExcept = (allocationKey: string): number =>
    allocations.reduce((sum, item, index) => {
      const key = getAllocationKey(item, index, preview?.summary?.nodes);
      return sum + (key === allocationKey ? 0 : getAmount(key, toNumber(item.cv)));
    }, 0);

  const getAmountMaximum = (allocationKey: string): number =>
    Math.max(0, totalCV - getCurrentTotalExcept(allocationKey));

  const updateAmount = (allocationKey: string, rawValue: string) => {
    setAmounts((current) => {
      if (rawValue.trim() === "") {
        return { ...current, [allocationKey]: "" };
      }

      const parsed = Number(rawValue);
      if (!Number.isFinite(parsed)) return current;

      const otherTotal = allocations.reduce((sum, item, index) => {
        const key = getAllocationKey(item, index, preview?.summary?.nodes);
        return sum + (key === allocationKey ? 0 : getAmount(key, toNumber(item.cv)));
      }, 0);
      const maximum = Math.max(0, totalCV - otherTotal);
      const safeValue = Math.max(0, Math.min(parsed, maximum));

      return {
        ...current,
        [allocationKey]: String(Math.round(safeValue * 10000) / 10000),
      };
    });
  };

  const adjustAmount = (
    allocationKey: string,
    fallback: number,
    direction: "increase" | "decrease",
  ) => {
    const currentAmount = getAmount(allocationKey, fallback);
    const maximum = getAmountMaximum(allocationKey);
    const nextAmount =
      direction === "increase"
        ? Math.min(maximum, currentAmount + 1)
        : Math.max(0, currentAmount - 1);
    updateAmount(allocationKey, String(nextAmount));
  };

  const updateExtraTcParent = (target: string, selectedKey: string) => {
    const option = placementOptions.find((item) => item.key === selectedKey);
    if (!option) return;

    setExtraTcRows((current) =>
      current.map((row) =>
        row.target === target
          ? {
            ...row,
            placementMemberId: option.memberId,
            baId: option.baId,
          }
          : row,
      ),
    );
  };

  const updateExtraTcSide = (target: string, value: string) => {
    const side = Number(value);
    if (side !== 1 && side !== 2) return;

    setExtraTcRows((current) =>
      current.map((row) => (row.target === target ? { ...row, side } : row)),
    );
  };

  const buildRequestPayload = () => {
    const nodes = preview?.summary?.nodes;

    const requestAllocations = allocations
      .map((item, index) => {
        const key = getAllocationKey(item, index, nodes);
        const cv = getAmount(key, toNumber(item.cv));
        if (cv <= 0) return null;

        if (hasExtraTc) {
          const extraIndex = getAllocationExtraIndex(item);
          if (extraIndex === null) return null;
          return { extra_tc: extraIndex, cv };
        }

        const baId = getExistingBaId(item, nodes);
        if (!baId) {
          throw new Error(
            `BA ID is missing for allocation ${String(item.target ?? index)}.`,
          );
        }
        return { ba_id: baId, cv };
      })
      .filter(
        (item): item is { extra_tc: number; cv: number } | { ba_id: string; cv: number } =>
          item !== null,
      );

    const requestExtraTcs = hasExtraTc
      ? extraTcRows.map((row) => {
        if (
          !row.placementMemberId ||
          !row.baId ||
          row.baId === "—" ||
          (row.side !== 1 && row.side !== 2)
        ) {
          throw new Error(`Complete the placement details for ${row.label}.`);
        }

        return {
          placement_member_id: row.placementMemberId,
          placement_ba_id: row.baId,
          side: Number(row.side),
        };
      })
      : [];

    return {
      allocations: requestAllocations,
      extra_tcs: requestExtraTcs,
    };
  };

  const buildCallbackAllocations = (
    requestAllocations: Array<
      { extra_tc: number; cv: number } | { ba_id: string; cv: number }
    >,
  ): BVAllocationSelection[] => {
    if (hasExtraTc) {
      return requestAllocations.map((item) => {
        if (!("extra_tc" in item)) {
          throw new Error("Unexpected BA allocation in Extra TC mode.");
        }
        const placement = extraTcRows.find((row) => row.index === item.extra_tc);
        return {
          target: `${EXTRA_TC_TARGET_PREFIX}${item.extra_tc}`,
          extra_tc: item.extra_tc,
          cv: item.cv.toFixed(4),
          reason: "extra_tc",
          ...(placement?.placementMemberId !== undefined
            ? { placement_member_id: placement.placementMemberId }
            : {}),
          ...(placement?.baId && placement.baId !== "—"
            ? { placement_ba_id: placement.baId }
            : {}),
          ...(placement?.side !== undefined ? { side: placement.side } : {}),
        };
      });
    }

    return requestAllocations.map((item) => {
      if (!("ba_id" in item)) {
        throw new Error("Unexpected Extra TC allocation without Extra TCs.");
      }
      return {
        target: item.ba_id,
        extra_tc: null,
        cv: item.cv.toFixed(4),
        reason: "manual",
        ba_id: item.ba_id,
      };
    });
  };

  const handleContinue = async () => {
    if (busy || !canContinue) return;

    try {
      setSubmitError(null);
      const payload = buildRequestPayload();
      setIsContinuing(true);

      const response = await updateCVAllocation(payload as any).unwrap();
      if (response?.success === false) {
        throw new Error(response.message || "CV allocation could not be updated.");
      }

      // Keep modal and loader mounted until CartPage changes the route.
      const accepted = onContinue(buildCallbackAllocations(payload.allocations as any));
      if (accepted === false) setIsContinuing(false);
    } catch (error: unknown) {
      const apiMessage = (error as { data?: { message?: string } })?.data?.message;
      setSubmitError(
        apiMessage ||
        (error instanceof Error ? error.message : "") ||
        "Failed to update CV allocation. Please try again.",
      );
      setIsContinuing(false);
    }
  };

  // Explicit Skip action: do not call Update CV Allocation; let CartPage route
  // directly to checkout. The overlay remains visible until that route loads.
  const handleSkip = () => {
    if (busy) return;
    setSubmitError(null);
    setIsContinuing(true);

    try {
      const accepted = onContinue([]);
      if (accepted === false) setIsContinuing(false);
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
          className="flex max-h-[94dvh] w-full max-w-[1120px] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_90px_rgba(0,0,0,0.35)]"
        >
          {/* HEADER */}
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
                  Distribute the available CV manually. Already-qualified Tracking
                  Centres are locked and cannot be changed.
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

          {/* BODY */}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
            {/* SUMMARY */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-stretch">
              <div className="rounded-xl border border-[#DDEBE2] bg-[#F5FBF7] p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#668070]">
                  CV available to distribute
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-[28px] font-bold tracking-[-0.04em] text-[#173E2B]">
                    {formatCV(totalCV)}
                  </span>
                  <span className="text-[11px] font-medium text-[#668070]">CV</span>
                </div>
                {preview?.main_ba_id && (
                  <p className="mt-1 text-[10px] text-[#748278]">
                    Main BA ID: {preview.main_ba_id}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#DDEBE2] pt-3 text-[10px] text-[#668070]">
                  <span>
                    Qualification CV: <strong>{formatCV(qualificationCV)}</strong>
                  </span>
                  <span>
                    CV per Extra TC: <strong>{formatCV(cvPerExtraTc)}</strong>
                  </span>
                  <span>
                    Extra TC count: <strong>{extraTcCount}</strong>
                  </span>
                </div>
              </div>

           
            </div>

            {/* EXISTING TRACKING CENTRES: QUALIFIED ROWS ARE READ-ONLY */}
            <div className="mt-5 overflow-hidden rounded-xl border border-[#E4E7EC]">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F5F6F7] px-4 py-3 sm:px-5">
                <h3 className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#667085]">
                  Existing Tracking Centres
                </h3>
                <span className="text-[9px] font-medium text-[#98A2B3]">
                  TC 001 – TC 003
                </span>
              </div>

              <div className="hidden grid-cols-[minmax(150px,1.4fr)_minmax(90px,0.7fr)_minmax(190px,1.1fr)_minmax(90px,0.7fr)] gap-3 border-b border-[#EAECF0] bg-white px-4 py-2.5 text-[9px] font-bold uppercase tracking-[0.06em] text-[#98A2B3] sm:grid sm:px-5">
                <span>TC details</span>
                <span className="text-right">Existing CV</span>
                <span className="text-center">New CV to add</span>
                <span className="text-right">Final CV</span>
              </div>

              <div className="divide-y divide-[#EAECF0]">
                {existingTcRows.map((row) => {
                  const newCV = getAmount(row.allocationKey, row.fallbackNewCV);
                  const maximum = getAmountMaximum(row.allocationKey);
                  const canEdit = !row.isQualified && !hasExtraTc;
                  const finalCV = row.existingCV + newCV;

                  return (
                    <div
                      key={row.key}
                      className="grid grid-cols-2 gap-x-3 gap-y-2 px-4 py-3.5 sm:grid-cols-[minmax(150px,1.4fr)_minmax(90px,0.7fr)_minmax(190px,1.1fr)_minmax(90px,0.7fr)] sm:items-center sm:px-5"
                    >
                      <div className="col-span-2 min-w-0 sm:col-span-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[12px] font-semibold text-[#202B23]">
                            {row.label}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[8px] font-semibold ${row.isQualified
                                ? "bg-[#EAF7EF] text-[#16845B]"
                                : "bg-[#FFF7E8] text-[#A15C00]"
                              }`}
                          >
                            {row.isQualified ? "Qualified" : "Not qualified"}
                          </span>
                        </div>
                        <p className="mt-0.5 break-all text-[10px] text-[#89919D]">
                          {row.baId}
                        </p>
                        {!row.isQualified && row.requiredCV > 0 && (
                          <p className="mt-0.5 text-[9px] text-[#98A2B3]">
                            Required qualification CV: {formatCV(row.requiredCV)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:block sm:text-right">
                        <span className="text-[9px] text-[#98A2B3] sm:hidden">
                          Existing CV
                        </span>
                        <span className="text-[12px] font-medium tabular-nums text-[#475467]">
                          {formatCV(row.existingCV)}
                        </span>
                      </div>

                      <div>
                        <p className="mb-1 text-[9px] text-[#98A2B3] sm:hidden">
                          New CV to add
                        </p>
                        {canEdit ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                adjustAmount(row.allocationKey, row.fallbackNewCV, "decrease")
                              }
                              disabled={busy || newCV <= 0}
                              aria-label={`Decrease ${row.label} CV`}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D0D5DD] bg-white text-[#475467] transition hover:border-[#16845B] hover:text-[#16845B] disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              max={maximum}
                              step="0.0001"
                              value={amounts[row.allocationKey] ?? String(row.fallbackNewCV)}
                              disabled={busy}
                              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                                updateAmount(row.allocationKey, event.target.value)
                              }
                              aria-label={`New CV for ${row.label}`}
                              className="h-9 min-w-0 flex-1 rounded-lg border border-[#D0D5DD] bg-white px-2 text-center text-[12px] font-semibold tabular-nums text-[#202B23] outline-none focus:border-[#16845B] disabled:bg-[#F2F4F7]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                adjustAmount(row.allocationKey, row.fallbackNewCV, "increase")
                              }
                              disabled={busy || newCV >= maximum || remainingCV <= 0}
                              aria-label={`Increase ${row.label} CV`}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#16845B] bg-[#16845B] text-white transition hover:bg-[#106B49] disabled:cursor-not-allowed disabled:border-[#D0D5DD] disabled:bg-[#F2F4F7] disabled:text-[#98A2B3]"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between sm:justify-center">
                            <span className="text-[9px] text-[#98A2B3] sm:hidden">
                              Locked
                            </span>
                            <span className="text-[12px] font-semibold tabular-nums text-[#475467]">
                              {formatCV(newCV)}
                            </span>
                          </div>
                        )}
                        {canEdit && (
                          <p className="mt-1 text-right text-[9px] text-[#98A2B3]">
                            Maximum: {formatCV(maximum)} CV
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:block sm:text-right">
                        <span className="text-[9px] text-[#98A2B3] sm:hidden">
                          Final CV
                        </span>
                        <span className="text-[12px] font-semibold tabular-nums text-[#173E2B]">
                          {formatCV(finalCV)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="border-t border-[#EAECF0] bg-[#FCFCFD] px-4 py-2.5 text-[10px] text-[#667085] sm:px-5">
                Qualified Tracking Centres are locked. Their existing CV and allocation cannot be edited.
              </p>
            </div>

            {/* EXTRA TRACKING CENTRES */}
            {hasExtraTc && (
              <div className="mt-5 overflow-hidden rounded-xl border border-[#E4E7EC]">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F5F6F7] px-4 py-3 sm:px-5">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#667085]">
                    Extra Tracking Centres
                  </h3>
                  <span className="rounded-full bg-[#EAF7EF] px-2 py-1 text-[9px] font-semibold text-[#16845B]">
                    {extraTcCount} Extra TCs
                  </span>
                </div>

                <div className="hidden grid-cols-[minmax(130px,0.8fr)_minmax(190px,1.1fr)_minmax(210px,1.3fr)_minmax(90px,0.7fr)] gap-3 border-b border-[#EAECF0] bg-white px-4 py-2.5 text-[9px] font-bold uppercase tracking-[0.06em] text-[#98A2B3] sm:grid sm:px-5">
                  <span>Extra TC details</span>
                  <span>Placement parent / side</span>
                  <span className="text-center">New CV to add</span>
                  <span className="text-right">Allocated CV</span>
                </div>

                <div className="divide-y divide-[#EAECF0]">
                  {extraTcRows.map((row) => {
                    const amount = getAmount(row.allocationKey, row.fallbackCV);
                    const maximum = getAmountMaximum(row.allocationKey);
                    const selectedParentKey =
                      row.placementMemberId !== undefined && row.baId !== "—"
                        ? `${row.placementMemberId}::${row.baId}`
                        : "";
                    const rowPlacementOptions = placementOptions.some(
                      (option) => option.key === selectedParentKey,
                    )
                      ? placementOptions
                      : selectedParentKey
                        ? [
                          ...placementOptions,
                          {
                            key: selectedParentKey,
                            memberId: Number(row.placementMemberId),
                            baId: row.baId,
                          },
                        ]
                        : placementOptions;

                    return (
                      <div
                        key={row.target}
                        className="grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-[minmax(130px,0.8fr)_minmax(190px,1.1fr)_minmax(210px,1.3fr)_minmax(90px,0.7fr)] sm:items-center sm:px-5"
                      >
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold text-[#202B23]">
                            {row.label}
                          </p>

                        </div>

                        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-[minmax(0,1fr)_100px]">
                          <label className="min-w-0">
                            <span className="mb-1 block text-[9px] text-[#98A2B3]">
                              Placement parent
                            </span>
                            <select
                              value={selectedParentKey}
                              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                                updateExtraTcParent(row.target, event.target.value)
                              }
                              disabled={busy || rowPlacementOptions.length === 0}
                              className="h-10 w-full min-w-0 rounded-lg border border-[#D0D5DD] bg-white px-2 text-[10px] font-medium text-[#344054] outline-none focus:border-[#16845B] disabled:bg-[#F2F4F7]"
                              aria-label={`Placement parent for ${row.label}`}
                            >
                              {rowPlacementOptions.length === 0 ? (
                                <option value="">No placement options</option>
                              ) : (
                                rowPlacementOptions.map((option) => (
                                  <option key={option.key} value={option.key}>
                                    {option.baId}
                                  </option>
                                ))
                              )}
                            </select>
                          </label>

                          <label>
                            <span className="mb-1 block text-[9px] text-[#98A2B3]">
                              Side
                            </span>
                            <select
                              value={row.side === 1 || row.side === 2 ? String(row.side) : ""}
                              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                                updateExtraTcSide(row.target, event.target.value)
                              }
                              disabled={busy}
                              className="h-10 w-full rounded-lg border border-[#D0D5DD] bg-white px-2 text-[10px] font-medium text-[#344054] outline-none focus:border-[#16845B] disabled:bg-[#F2F4F7]"
                              aria-label={`Placement side for ${row.label}`}
                            >
                              <option value="">Select side</option>
                              <option value="1">Left</option>
                              <option value="2">Right</option>
                            </select>
                          </label>
                        </div>

                        <div>
                          <p className="mb-1 text-[9px] text-[#89919D] sm:hidden">
                            New CV to add
                          </p>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                adjustAmount(row.allocationKey, row.fallbackCV, "decrease")
                              }
                              disabled={busy || amount <= 0}
                              aria-label={`Decrease ${row.label} CV`}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#D0D5DD] bg-white text-[#475467] transition hover:border-[#16845B] hover:text-[#16845B] disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              max={maximum}
                              step="0.0001"
                              value={amounts[row.allocationKey] ?? String(row.fallbackCV)}
                              disabled={busy}
                              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                                updateAmount(row.allocationKey, event.target.value)
                              }
                              aria-label={`New CV for ${row.label}`}
                              className="h-10 min-w-0 flex-1 rounded-lg border border-[#D0D5DD] bg-white px-2 text-center text-[12px] font-semibold tabular-nums text-[#202B23] outline-none focus:border-[#16845B] disabled:bg-[#F2F4F7]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                adjustAmount(row.allocationKey, row.fallbackCV, "increase")
                              }
                              disabled={busy || amount >= maximum || remainingCV <= 0}
                              aria-label={`Increase ${row.label} CV`}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#16845B] bg-[#16845B] text-white transition hover:bg-[#106B49] disabled:cursor-not-allowed disabled:border-[#D0D5DD] disabled:bg-[#F2F4F7] disabled:text-[#98A2B3]"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-1 text-right text-[9px] text-[#98A2B3]">
                            Maximum: {formatCV(maximum)} CV
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:block sm:text-right">
                          <span className="text-[9px] text-[#98A2B3] sm:hidden">
                            Allocated CV
                          </span>
                          <span className="text-[13px] font-semibold tabular-nums text-[#173E2B]">
                            {formatCV(amount)} CV
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {extraTcRows.length !== extraTcCount && (
                  <div className="border-t border-[#F2B8AF] bg-[#FFF5F2] px-4 py-3 text-[10px] text-[#B42318] sm:px-5">
                    The API reports {extraTcCount} Extra TCs, but {extraTcRows.length} placement records were returned. Refresh the checkout summary before continuing.
                  </div>
                )}
              </div>
            )}

            {/* VALIDATION / BLOCKING MESSAGES */}
            {blockingMessages.length > 0 && (
              <div role="alert" className="mt-4 rounded-xl border border-[#F2B8AF] bg-[#FFF5F2] p-3.5">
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
                <span>Backend validations pending: {failedValidations.join(", ")}</span>
              </div>
            )}

            {!allocationBalanced && (
              <div className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF8E8] p-3 text-[10px] text-[#946200]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Allocated CV must equal available CV. Remaining: {formatCV(remainingCV)} CV.
                </span>
              </div>
            )}

            {!placementComplete && hasExtraTc && (
              <div className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF8E8] p-3 text-[10px] text-[#946200]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Complete the placement parent and side for every Extra TC.</span>
              </div>
            )}

            {submitError && (
              <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF2F0] p-3 text-[11px] text-[#B42318]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}
          </div>

          {/* FOOTER */}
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
                disabled={busy || !canContinue}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#173E2B] px-5 text-[12px] font-semibold text-white transition hover:bg-[#20543A] disabled:cursor-not-allowed disabled:bg-[#AAB8AF]"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {isUpdatingCV ? "Updating CV..." : "Redirecting to checkout..."}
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

      {/* Full-screen loader remains until CartPage changes route. */}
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
