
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
  Lock,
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

/**
 * Backend can return this instead of a normal CV preview:
 *
 * {
 *   "error": "Preview unavailable: memberDetails() refused: Member not found"
 * }
 */
export interface IgniteCVPreviewError {
  error?: string;
  message?: string;
}

/**
 * The component accepts either a valid preview or an error response.
 */
export type IgniteCVPreviewInput =
  | IgniteCVPreview
  | IgniteCVPreviewError
  | null;

/**
 * Snapshot passed to CartPage and persisted before checkout navigation.
 */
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

  preview?: IgniteCVPreviewInput;

  /**
   * Optional separate error string.
   * Useful when CartPage extracts ignite_cv_preview.error.
   */
  previewError?: string | null;

  isSubmitting?: boolean;

  onClose: () => void;

  /**
   * Empty allocations means user skipped CV allocation
   * and wants to proceed directly to payment.
   *
   * Return false only when CartPage rejects navigation.
   */
  onContinue: (
    allocations: BVAllocationSelection[],
  ) => boolean | void;
}

type CVAllocationRequestItem =
  | { ba_id: string; cv: number }
  | { extra_tc: number; cv: number };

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
  value.toLocaleString("en-IN", {
    maximumFractionDigits: 4,
  });

const getPreviewError = (
  preview: IgniteCVPreviewInput | undefined,
  explicitError?: string | null,
): string | null => {
  if (explicitError?.trim()) {
    return explicitError.trim();
  }

  if (!preview || typeof preview !== "object") {
    return null;
  }

  const errorResponse = preview as IgniteCVPreviewError;

  if (typeof errorResponse.error === "string" && errorResponse.error.trim()) {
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
  previewError?: string | null,
): IgniteCVPreview | null => {
  if (!preview || previewError?.trim()) {
    return null;
  }

  if (typeof preview !== "object") {
    return null;
  }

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
  preview?: IgniteCVPreview | null,
): number => {
  if (!preview) return 0;

  const rawValue =
    preview.total_cv ??
    preview.summary?.total_cv ??
    preview.base_product_cv ??
    preview.summary?.base_product_cv;

  const parsed = Number(rawValue);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }

  return parsed;
};

const normalizeTcLabel = (value: unknown): string | null => {
  if (value === undefined || value === null || !String(value).trim()) {
    return null;
  }

  const raw = String(value).trim();
  const number = raw.replace(/^TC[\s-]*/i, "").trim();

  return number ? `TC-${number.padStart(3, "0")}` : raw;
};

const getExtraTcIndexFromTarget = (
  target: unknown,
): number | null => {
  const match = String(target ?? "")
    .trim()
    .match(/^extra_tc:(\d+)$/i);

  return match ? Number(match[1]) : null;
};

const getAllocationExtraIndex = (
  item: IgniteCVAllocation,
): number | null => {
  if (item.extra_tc !== undefined && item.extra_tc !== null) {
    const index = Number(item.extra_tc);

    return Number.isInteger(index) && index >= 0
      ? index
      : null;
  }

  return getExtraTcIndexFromTarget(item.target);
};

const findAllocationForExistingTc = (
  allocations: IgniteCVAllocation[],
  baId?: string,
): IgniteCVAllocation | undefined => {
  const normalizedBaId = String(baId ?? "").trim();

  if (!normalizedBaId) return undefined;

  return allocations.find(
    (item) => String(item.ba_id ?? "").trim() === normalizedBaId,
  );
};

const findAllocationForExtraTc = (
  allocations: IgniteCVAllocation[],
  index: number,
): IgniteCVAllocation | undefined =>
  allocations.find(
    (item) => getAllocationExtraIndex(item) === index,
  );

/* =========================================================
   EXISTING TC ROWS
========================================================= */

const buildExistingTcRows = (
  preview?: IgniteCVPreview | null,
): ExistingTcRow[] => {
  const nodes = preview?.summary?.nodes ?? {};

  const allocations = Array.isArray(preview?.allocations)
    ? preview.allocations
    : [];

  return EXISTING_TC_KEYS.map((key) => {
    const node = nodes[key];

    const baId = String(
      node?.ba_id ??
        (key === "001" ? preview?.main_ba_id : "") ??
        "",
    ).trim();

    const allocation = findAllocationForExistingTc(
      allocations,
      baId,
    );

    /**
     * TC-001 fixed allocation must come from allocations[].cv.
     * Do not take its new allocated CV from summary.nodes.cv_allocated.
     */
    const existingCV = toNumber(node?.cv_allocated);
    const allocationCV = toNumber(allocation?.cv);

    return {
      key,
      label: `TC-${key}`,
      baId: baId || "—",
      existingCV,
      allocatedCV: allocationCV,
      finalCV: existingCV + allocationCV,
      allocationKey: `ba:${baId || key}`,
      fallbackNewCV: allocationCV,
      isQualified: node?.already_qualified === true,
      requiredCV: toNumber(node?.needs_cv),
    };
  });
};

/* =========================================================
   EXTRA TC ROWS
========================================================= */

const buildExtraTcRows = (
  preview?: IgniteCVPreview | null,
): ExtraTcRow[] => {
  const extraTcs = Array.isArray(preview?.extra_tcs)
    ? preview.extra_tcs
    : [];

  const allocations = Array.isArray(preview?.allocations)
    ? preview.allocations
    : [];

  return extraTcs.map((tc, arrayIndex) => {
    const index =
      tc.index !== undefined &&
      Number.isInteger(Number(tc.index)) &&
      Number(tc.index) >= 0
        ? Number(tc.index)
        : arrayIndex;

    const allocation = findAllocationForExtraTc(
      allocations,
      index,
    );

    const label =
      normalizeTcLabel(tc.label) ??
      normalizeTcLabel(allocation?.label) ??
      normalizeTcLabel(allocation?.extra_tc_label) ??
      normalizeTcLabel(tc.tc_number) ??
      normalizeTcLabel(tc.tc) ??
      normalizeTcLabel(tc.name) ??
      `TC-${String(index + 4).padStart(3, "0")}`;

    return {
      target: `${EXTRA_TC_TARGET_PREFIX}${index}`,
      index,
      label,

      baId: String(
        tc.placement_ba_id ??
          allocation?.placement_ba_id ??
          "—",
      ),

      placementMemberId:
        tc.placement_member_id ??
        allocation?.placement_member_id,

      side: tc.side ?? allocation?.side,

      allocationKey: `extra:${index}`,

      fallbackCV: toNumber(
        allocation?.cv ??
          tc.cv ??
          tc.allocated_cv ??
          tc.cv_to_add,
      ),
    };
  });
};

/* =========================================================
   PLACEMENT OPTIONS
========================================================= */

const buildPlacementOptions = (
  preview?: IgniteCVPreview | null,
): PlacementOption[] => {
  const extraTcs = Array.isArray(preview?.extra_tcs)
    ? preview.extra_tcs
    : [];

  const unique = new Map<string, PlacementOption>();

  extraTcs.forEach((tc) => {
    const memberId = Number(tc.placement_member_id);
    const baId = String(tc.placement_ba_id ?? "").trim();

    if (!Number.isInteger(memberId) || memberId <= 0 || !baId) {
      return;
    }

    const key = `${memberId}::${baId}`;

    if (!unique.has(key)) {
      unique.set(key, {
        key,
        memberId,
        baId,
      });
    }
  });

  return Array.from(unique.values());
};

/* =========================================================
   INITIAL AMOUNTS
========================================================= */

const getInitialAmounts = (
  existingRows: ExistingTcRow[],
  extraRows: ExtraTcRow[],
): Record<string, string> => {
  const initial: Record<string, string> = {};

  /**
   * TC-001 is fixed.
   * TC-002 and TC-003 are editable.
   */
  existingRows.forEach((row) => {
    if (row.key !== "001") {
      initial[row.allocationKey] = String(row.fallbackNewCV);
    }
  });

  extraRows.forEach((row) => {
    initial[row.allocationKey] = String(row.fallbackCV);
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
  const [amounts, setAmounts] = useState<Record<string, string>>(
    {},
  );

  const [extraTcRows, setExtraTcRows] = useState<ExtraTcRow[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isContinuing, setIsContinuing] = useState(false);

  /**
   * Prevent automatic reopening when the user closes an error modal.
   * A changed preview error will automatically show the modal again.
   */
  const [errorModalDismissed, setErrorModalDismissed] =
    useState(false);

  const [updateCVAllocation, { isLoading: isUpdatingCV }] =
    useUpdateCVAllocationMutation();

  /* =======================================================
     PREVIEW ERROR / INVALID CV HANDLING
  ======================================================= */

  const previewErrorText = getPreviewError(
    preview,
    previewError,
  );

  const previewData = getPreviewData(
    preview,
    previewError,
  );

  const totalCV = getPreviewTotalCV(previewData);

  /**
   * If preview is unavailable, or the available CV is invalid,
   * allocation should not block checkout.
   */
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

  /**
   * Automatically open the modal when the backend returns
   * ignite_cv_preview.error or an invalid CV value.
   *
   * This works even when CartPage has not set isOpen to true,
   * provided this component is mounted.
   */
  useEffect(() => {
    if (unavailableKey) {
      setErrorModalDismissed(false);
    }
  }, [unavailableKey]);

  const modalIsOpen =
    isOpen ||
    (Boolean(unavailableKey) && !errorModalDismissed);

  const busy =
    isSubmitting ||
    isUpdatingCV ||
    isContinuing;

  const handleClose = () => {
    if (busy) return;

    if (unavailableKey) {
      setErrorModalDismissed(true);
    }

    onClose();
  };

  /* =======================================================
     PREVIEW DATA
  ======================================================= */

  const existingTcRows = useMemo(
    () => buildExistingTcRows(previewData),
    [previewData],
  );

  const placementOptions = useMemo(
    () => buildPlacementOptions(previewData),
    [previewData],
  );

  const extraTcCount = Math.max(
    0,
    Math.floor(
      toNumber(
        previewData?.summary?.extra_tc_count ??
          previewData?.extra_tcs?.length ??
          0,
      ),
    ),
  );

  const hasExtraTc = extraTcCount > 0;

  /* =======================================================
     INITIALISE ALLOCATION VALUES
  ======================================================= */

  useEffect(() => {
    if (
      !modalIsOpen ||
      previewUnavailable ||
      isContinuing
    ) {
      return;
    }

    const initialExistingRows =
      buildExistingTcRows(previewData);

    const initialExtraRows =
      buildExtraTcRows(previewData);

    setAmounts(
      getInitialAmounts(
        initialExistingRows,
        initialExtraRows,
      ),
    );

    setExtraTcRows(initialExtraRows);
    setSubmitError(null);
  }, [
    modalIsOpen,
    previewUnavailable,
    previewData,
    isContinuing,
  ]);

  /* =======================================================
     BODY SCROLL + ESCAPE
  ======================================================= */

  useEffect(() => {
    if (!modalIsOpen) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        handleClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;

      window.removeEventListener(
        "keydown",
        handleKeyDown,
      );
    };
  }, [
    modalIsOpen,
    busy,
    onClose,
    unavailableKey,
  ]);

  /* =======================================================
     BEFORE UNLOAD
  ======================================================= */

  useEffect(() => {
    if (!modalIsOpen || !isContinuing) return;

    const handleBeforeUnload = (
      event: BeforeUnloadEvent,
    ) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener(
      "beforeunload",
      handleBeforeUnload,
    );

    return () => {
      window.removeEventListener(
        "beforeunload",
        handleBeforeUnload,
      );
    };
  }, [modalIsOpen, isContinuing]);

  /* =======================================================
     CV AMOUNT HELPERS
  ======================================================= */

  const getAmount = (
    key: string,
    fallback: number,
  ): number => toNumber(amounts[key] ?? fallback);

  const fixedAllocatedCV = useMemo(
    () =>
      existingTcRows.reduce(
        (sum, row) =>
          sum +
          (row.key === "001" ? row.allocatedCV : 0),
        0,
      ),
    [existingTcRows],
  );

  const editableAllocationRows = useMemo(
    () => [
      ...existingTcRows
        .filter((row) => row.key !== "001")
        .map((row) => ({
          allocationKey: row.allocationKey,
          fallbackCV: row.fallbackNewCV,
        })),

      ...extraTcRows.map((row) => ({
        allocationKey: row.allocationKey,
        fallbackCV: row.fallbackCV,
      })),
    ],
    [existingTcRows, extraTcRows],
  );

  const allocatedCV = useMemo(
    () =>
      fixedAllocatedCV +
      editableAllocationRows.reduce(
        (sum, row) =>
          sum +
          getAmount(
            row.allocationKey,
            row.fallbackCV,
          ),
        0,
      ),
    [
      fixedAllocatedCV,
      editableAllocationRows,
      amounts,
    ],
  );

  const remainingCV = totalCV - allocatedCV;

  const exceedsTotal =
    allocatedCV > totalCV + CV_EPSILON;

  const allocationBalanced =
    Math.abs(remainingCV) <= CV_EPSILON &&
    !exceedsTotal;

  /* =======================================================
     BACKEND VALIDATIONS
  ======================================================= */

  const blockingMessages = Array.isArray(
    previewData?.blocking,
  )
    ? previewData.blocking.filter(
        (message): message is string =>
          Boolean(message),
      )
    : [];

  const validationEntries = Object.entries(
    previewData?.validations ?? {},
  );

  const validationsPassed = validationEntries.every(
    ([, value]) => value === true,
  );

  const failedValidations = validationEntries
    .filter(([, value]) => value !== true)
    .map(([key]) => key);

  /* =======================================================
     EXTRA TC VALIDATION
  ======================================================= */

  const extraTcIndexes = extraTcRows.map(
    (row) => row.index,
  );

  const uniqueExtraTcIndexes = new Set(
    extraTcIndexes,
  );

  const previewAllocations = Array.isArray(
    previewData?.allocations,
  )
    ? previewData.allocations
    : [];

  const extraTcEntitlementValid = hasExtraTc
    ? extraTcRows.length === extraTcCount &&
      uniqueExtraTcIndexes.size === extraTcCount &&
      Array.from(
        { length: extraTcCount },
        (_, index) => index,
      ).every((index) =>
        uniqueExtraTcIndexes.has(index),
      ) &&
      extraTcRows.every((row) =>
        previewAllocations.some(
          (allocation) =>
            getAllocationExtraIndex(allocation) ===
            row.index,
        ),
      )
    : extraTcRows.length === 0 &&
      extraTcCount === 0;

  /* =======================================================
     PLACEMENT VALIDATION
  ======================================================= */

  const placementDuplicateKeys = extraTcRows
    .filter(
      (row) =>
        row.baId !== "—" &&
        (row.side === 1 || row.side === 2),
    )
    .map((row) => `${row.baId}::${row.side}`);

  const duplicatePlacement =
    new Set(placementDuplicateKeys).size !==
    placementDuplicateKeys.length;

  const occupiedPlacementKeys = extraTcRows
    .filter(
      (row) =>
        Number.isInteger(
          Number(row.placementMemberId),
        ) &&
        Number(row.placementMemberId) > 0 &&
        (row.side === 1 || row.side === 2),
    )
    .map(
      (row) =>
        `${row.placementMemberId}::${row.side}`,
    );

  const occupiedPlacement =
    new Set(occupiedPlacementKeys).size !==
    occupiedPlacementKeys.length;

  const placementComplete =
    !hasExtraTc ||
    (extraTcRows.length === extraTcCount &&
      extraTcRows.every(
        (row) =>
          Number.isInteger(
            Number(row.placementMemberId),
          ) &&
          Number(row.placementMemberId) > 0 &&
          Boolean(row.baId && row.baId !== "—") &&
          (row.side === 1 || row.side === 2),
      ));

  /* =======================================================
     CAN CONTINUE VALIDATION
  ======================================================= */

  const canContinue =
    !previewUnavailable &&
    Boolean(previewData) &&
    allocationBalanced &&
    validationsPassed &&
    blockingMessages.length === 0 &&
    extraTcEntitlementValid &&
    placementComplete &&
    !duplicatePlacement &&
    !occupiedPlacement;

  /* =======================================================
     MAXIMUM CV FOR A ROW
  ======================================================= */

  const getMaximumForRow = (
    allocationKey: string,
  ): number => {
    const otherTotal =
      fixedAllocatedCV +
      editableAllocationRows.reduce(
        (sum, row) => {
          if (row.allocationKey === allocationKey) {
            return sum;
          }

          return (
            sum +
            getAmount(
              row.allocationKey,
              row.fallbackCV,
            )
          );
        },
        0,
      );

    return Math.max(0, totalCV - otherTotal);
  };

  /* =======================================================
     UPDATE CV AMOUNT
  ======================================================= */

  const updateAmount = (
    allocationKey: string,
    rawValue: string,
  ) => {
    setAmounts((current) => {
      if (rawValue.trim() === "") {
        return {
          ...current,
          [allocationKey]: "",
        };
      }

      const parsed = Number(rawValue);

      if (!Number.isFinite(parsed)) {
        return current;
      }

      const otherTotal =
        fixedAllocatedCV +
        editableAllocationRows.reduce(
          (sum, row) => {
            if (row.allocationKey === allocationKey) {
              return sum;
            }

            return (
              sum +
              toNumber(
                current[row.allocationKey] ??
                  row.fallbackCV,
              )
            );
          },
          0,
        );

      const availableForRow = Math.max(
        0,
        totalCV - otherTotal,
      );

      const safeValue = Math.max(
        0,
        Math.min(parsed, availableForRow),
      );

      return {
        ...current,
        [allocationKey]: String(
          Math.round(safeValue * 10000) / 10000,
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
    direction: "increase" | "decrease",
  ) => {
    const currentAmount = getAmount(
      allocationKey,
      fallback,
    );

    const maximum =
      getMaximumForRow(allocationKey);

    const nextAmount =
      direction === "increase"
        ? Math.min(maximum, currentAmount + 1)
        : Math.max(0, currentAmount - 1);

    updateAmount(
      allocationKey,
      String(nextAmount),
    );
  };

  /* =======================================================
     EXTRA TC PARENT
  ======================================================= */

  const updateExtraTcParent = (
    target: string,
    selectedKey: string,
  ) => {
    const option = placementOptions.find(
      (item) => item.key === selectedKey,
    );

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

  /* =======================================================
     EXTRA TC SIDE
  ======================================================= */

  const updateExtraTcSide = (
    target: string,
    value: string,
  ) => {
    const side = Number(value);

    if (side !== 1 && side !== 2) return;

    setExtraTcRows((current) =>
      current.map((row) =>
        row.target === target
          ? { ...row, side }
          : row,
      ),
    );
  };

  /* =======================================================
     BUILD API PAYLOAD
  ======================================================= */

  const buildRequestPayload = () => {
    const allocations: CVAllocationRequestItem[] = [];

    existingTcRows.forEach((row) => {
      const cv =
        row.key === "001"
          ? row.allocatedCV
          : getAmount(
              row.allocationKey,
              row.fallbackNewCV,
            );

      if (!row.baId || row.baId === "—") {
        throw new Error(
          `BA ID is missing for ${row.label}. Refresh checkout summary.`,
        );
      }

      allocations.push({
        ba_id: row.baId,
        cv,
      });
    });

    const extra_tcs = extraTcRows.map((row) => {
      if (
        !row.placementMemberId ||
        !row.baId ||
        row.baId === "—" ||
        (row.side !== 1 && row.side !== 2)
      ) {
        throw new Error(
          `Complete the placement details for ${row.label}.`,
        );
      }

      const cv = getAmount(
        row.allocationKey,
        row.fallbackCV,
      );

      allocations.push({
        extra_tc: row.index,
        cv,
      });

      return {
        placement_member_id: row.placementMemberId,
        side: Number(row.side),
      };
    });

    return {
      allocations,
      extra_tcs,
    };
  };

  /* =======================================================
     CALLBACK SNAPSHOT
  ======================================================= */

  const buildCallbackSnapshot = (
    payload: ReturnType<typeof buildRequestPayload>,
  ): BVAllocationSelection[] =>
    payload.allocations.map((item) => {
      if ("extra_tc" in item) {
        const placement = extraTcRows.find(
          (row) => row.index === item.extra_tc,
        );

        return {
          target: `${EXTRA_TC_TARGET_PREFIX}${item.extra_tc}`,
          extra_tc: item.extra_tc,
          cv: item.cv.toFixed(4),
          reason: "extra_tc",

          ...(placement?.placementMemberId !== undefined
            ? {
                placement_member_id:
                  placement.placementMemberId,
              }
            : {}),

          ...(placement?.baId &&
          placement.baId !== "—"
            ? {
                placement_ba_id: placement.baId,
              }
            : {}),

          ...(placement?.side !== undefined
            ? { side: placement.side }
            : {}),
        };
      }

      return {
        target: item.ba_id,
        extra_tc: null,
        cv: item.cv.toFixed(4),
        reason: "manual",
        ba_id: item.ba_id,
      };
    });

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
        payload as any,
      ).unwrap();

      if (response?.success === false) {
        throw new Error(
          response.message ||
            "CV allocation could not be updated.",
        );
      }

      const accepted = onContinue(
        buildCallbackSnapshot(payload),
      );

      if (accepted === false) {
        setIsContinuing(false);
      }
    } catch (error: unknown) {
      const apiError = error as {
        data?: {
          message?: string;
          error?: string;
        };
        message?: string;
      };

      setSubmitError(
        apiError?.data?.message ||
          apiError?.data?.error ||
          apiError?.message ||
          (error instanceof Error
            ? error.message
            : "") ||
          "Failed to update CV allocation. Please try again.",
      );

      setIsContinuing(false);
    }
  };

  /* =======================================================
     SKIP CV & CONTINUE TO PAYMENT
  ======================================================= */

  const handleSkip = () => {
    if (busy) return;

    setSubmitError(null);
    setIsContinuing(true);

    try {
      /**
       * IMPORTANT:
       *
       * Do not call updateCVAllocation here.
       * Do not validate total CV.
       * Do not validate BA IDs.
       * Do not validate Extra TC placement.
       *
       * Empty allocations tells CartPage that the user
       * wants to skip CV allocation and go to payment.
       */
      const accepted = onContinue([]);

      if (accepted === false) {
        setIsContinuing(false);
      }
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Unable to continue to payment.",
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
        onMouseDown={(
          event: ReactMouseEvent<HTMLDivElement>,
        ) => {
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
                  Allocate your order CV across eligible
                  Tracking Centres. TC-001 keeps its
                  fixed qualification CV.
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
            {/*
              FALLBACK STATE:
              Preview error or invalid CV.
              User can skip directly to payment.
            */}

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
                    We could not retrieve a valid CV
                    allocation preview for this checkout.
                    You can skip CV allocation and continue
                    directly to payment.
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

                <div className="mt-5 flex items-start gap-2 rounded-lg bg-[#EAF7EF] p-3">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#16845B]" />

                  <p className="text-[11px] leading-5 text-[#286448]">
                    CV allocation is optional at this
                    stage. Choose Skip &amp; Continue to
                    Payment to proceed without submitting
                    a CV allocation request.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSkip}
                  disabled={busy}
                  className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#173E2B] px-5 text-[12px] font-semibold text-white transition hover:bg-[#20543A] disabled:cursor-not-allowed disabled:bg-[#AAB8AF]"
                >
                  {isContinuing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Redirecting to payment...
                    </>
                  ) : (
                    <>
                      Skip &amp; Continue to Payment
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            ) : (
              <>
                {/* MANUAL CV ALLOCATION CARD */}

                <div className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
                  {/* TITLE + SUMMARY */}

                  <div className="border-b border-[#EAECF0] px-4 py-4 sm:px-5">
                    <h3 className="text-[12px] font-semibold text-[#202B23]">
                      Manual CV allocation
                    </h3>

                    <p className="mt-1 text-[10px] text-[#667085]">
                      Main BA: {previewData?.main_ba_id || "—"}
                    </p>

                    <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-5">
                      <div>
                        <p className="text-[10px] text-[#667085]">
                          Order CV
                        </p>

                        <p className="mt-1 text-[19px] font-bold tabular-nums text-[#202B23] sm:text-[22px]">
                          {formatCV(totalCV)}
                        </p>
                      </div>

                      <div>
                        <p className="text-[10px] text-[#667085]">
                          Allocated CV
                        </p>

                        <p className="mt-1 text-[19px] font-bold tabular-nums text-[#202B23] sm:text-[22px]">
                          {formatCV(allocatedCV)}
                        </p>
                      </div>

                      <div>
                        <p className="text-[10px] text-[#667085]">
                          Remaining CV
                        </p>

                        <p
                          className={`mt-1 text-[19px] font-bold tabular-nums sm:text-[22px] ${
                            allocationBalanced
                              ? "text-[#16845B]"
                              : remainingCV < 0
                                ? "text-[#B42318]"
                                : "text-[#D97706]"
                          }`}
                        >
                          {formatCV(
                            Math.max(0, remainingCV),
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* EXISTING TRACKING CENTRES */}

                  <div className="divide-y divide-[#EAECF0] px-4 sm:px-5">
                    {existingTcRows.map((row) => {
                      const isLocked = row.key === "001";

                      const newCV = isLocked
                        ? row.allocatedCV
                        : getAmount(
                            row.allocationKey,
                            row.fallbackNewCV,
                          );

                      const maximum = isLocked
                        ? 0
                        : getMaximumForRow(
                            row.allocationKey,
                          );

                      const finalCV = isLocked
                        ? row.finalCV
                        : row.existingCV + newCV;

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

                              {isLocked && (
                                <span className="rounded-full bg-[#F2F4F7] px-1.5 py-0.5 text-[8px] font-semibold text-[#667085]">
                                  Fixed
                                </span>
                              )}
                            </div>

                            <p className="mt-0.5 break-all text-[10px] text-[#667085]">
                              {row.isQualified
                                ? "Qualified"
                                : "Not qualified"}
                              {" · Existing "}
                              {formatCV(row.existingCV)} CV
                            </p>

                            <p className="mt-1 text-[9px] text-[#667085]">
                              Final CV:{" "}
                              <span className="font-semibold text-[#344054]">
                                {formatCV(finalCV)}
                              </span>
                            </p>

                            {!isLocked &&
                              !row.isQualified &&
                              row.requiredCV > 0 && (
                                <p className="mt-1 text-[9px] text-[#98A2B3]">
                                  Required qualification CV:{" "}
                                  {formatCV(row.requiredCV)}
                                </p>
                              )}
                          </div>

                          {isLocked ? (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <span className="text-[11px] font-semibold tabular-nums text-[#667085]">
                                {formatCV(newCV)} CV
                              </span>

                              <Lock className="h-3 w-3 text-[#98A2B3]" />
                            </div>
                          ) : (
                            <div className="flex w-[160px] shrink-0 items-center gap-2 sm:w-[176px]">
                              <button
                                type="button"
                                onClick={() =>
                                  adjustAmount(
                                    row.allocationKey,
                                    row.fallbackNewCV,
                                    "decrease",
                                  )
                                }
                                disabled={busy || newCV <= 0}
                                aria-label={`Decrease ${row.label} CV`}
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C9D2CC] bg-[#F9FBF9] text-[#344054] shadow-sm transition hover:border-[#16845B] hover:bg-[#EAF7EF] hover:text-[#16845B] disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                <Minus className="h-4 w-4" />
                              </button>

                              <input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                max={maximum}
                                step="0.0001"
                                value={
                                  amounts[row.allocationKey] ??
                                  String(row.fallbackNewCV)
                                }
                                disabled={busy}
                                onChange={(
                                  event: ChangeEvent<HTMLInputElement>,
                                ) =>
                                  updateAmount(
                                    row.allocationKey,
                                    event.target.value,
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
                                    "increase",
                                  )
                                }
                                disabled={
                                  busy ||
                                  newCV >= maximum ||
                                  remainingCV <= 0
                                }
                                aria-label={`Increase ${row.label} CV`}
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C9D2CC] bg-[#F9FBF9] text-[#344054] shadow-sm transition hover:border-[#16845B] hover:bg-[#EAF7EF] hover:text-[#16845B] disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* EXTRA TC ROWS */}

                  {hasExtraTc && (
                    <div className="border-t border-[#EAECF0] px-4 sm:px-5">
                      <div className="divide-y divide-[#EAECF0]">
                        {extraTcRows.map((row) => {
                          const amount = getAmount(
                            row.allocationKey,
                            row.fallbackCV,
                          );

                          const maximum =
                            getMaximumForRow(
                              row.allocationKey,
                            );

                          const selectedParentKey =
                            row.placementMemberId !== undefined &&
                            row.baId !== "—"
                              ? `${row.placementMemberId}::${row.baId}`
                              : "";

                          const rowPlacementOptions =
                            placementOptions.some(
                              (option) =>
                                option.key ===
                                selectedParentKey,
                            )
                              ? placementOptions
                              : selectedParentKey
                                ? [
                                    ...placementOptions,
                                    {
                                      key: selectedParentKey,
                                      memberId: Number(
                                        row.placementMemberId,
                                      ),
                                      baId: row.baId,
                                    },
                                  ]
                                : placementOptions;

                          return (
                            <div
                              key={row.target}
                              className="grid grid-cols-1 items-center gap-3 py-4 lg:grid-cols-[minmax(115px,0.8fr)_minmax(320px,1.7fr)_190px] lg:gap-5"
                            >
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold text-[#202B23]">
                                  {row.label}
                                </p>

                                <p className="mt-0.5 text-[10px] text-[#667085]">
                                  Extra TC
                                </p>

                                <p className="mt-1 text-[10px] text-[#667085]">
                                  Final CV:{" "}
                                  <span className="font-semibold tabular-nums text-[#344054]">
                                    {formatCV(amount)}
                                  </span>
                                </p>
                              </div>

                              {/* PLACEMENT PARENT + SIDE */}

                              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_112px] items-end gap-2 sm:gap-3">
                                <label className="min-w-0">
                                  <span className="mb-1 block text-[9px] font-medium text-[#667085]">
                                    Placement parent
                                  </span>

                                  <select
                                    value={selectedParentKey}
                                    onChange={(
                                      event: ChangeEvent<HTMLSelectElement>,
                                    ) =>
                                      updateExtraTcParent(
                                        row.target,
                                        event.target.value,
                                      )
                                    }
                                    disabled={
                                      busy ||
                                      rowPlacementOptions.length === 0
                                    }
                                    className="h-9 w-full min-w-0 rounded-lg border border-[#D0D5DD] bg-white px-2.5 text-[11px] font-medium text-[#344054] outline-none transition focus:border-[#16845B] focus:ring-2 focus:ring-[#16845B]/10 disabled:bg-[#F2F4F7]"
                                    aria-label={`Placement parent for ${row.label}`}
                                  >
                                    {rowPlacementOptions.length === 0 ? (
                                      <option value="">
                                        No placement options
                                      </option>
                                    ) : (
                                      rowPlacementOptions.map(
                                        (option) => (
                                          <option
                                            key={option.key}
                                            value={option.key}
                                          >
                                            {option.baId}
                                          </option>
                                        ),
                                      )
                                    )}
                                  </select>
                                </label>

                                <label className="min-w-0">
                                  <span className="mb-1 block text-[9px] font-medium text-[#667085]">
                                    Side
                                  </span>

                                  <select
                                    value={
                                      row.side === 1 ||
                                      row.side === 2
                                        ? String(row.side)
                                        : ""
                                    }
                                    onChange={(
                                      event: ChangeEvent<HTMLSelectElement>,
                                    ) =>
                                      updateExtraTcSide(
                                        row.target,
                                        event.target.value,
                                      )
                                    }
                                    disabled={busy}
                                    className="h-9 w-full rounded-lg border border-[#D0D5DD] bg-white px-2 text-[11px] font-medium text-[#344054] outline-none transition focus:border-[#16845B] focus:ring-2 focus:ring-[#16845B]/10 disabled:bg-[#F2F4F7]"
                                    aria-label={`Placement side for ${row.label}`}
                                  >
                                    <option value="">
                                      Select
                                    </option>
                                    <option value="1">
                                      Left
                                    </option>
                                    <option value="2">
                                      Right
                                    </option>
                                  </select>
                                </label>
                              </div>

                              {/* CV STEPPER */}

                              <div className="flex w-full items-center gap-2 lg:w-[190px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    adjustAmount(
                                      row.allocationKey,
                                      row.fallbackCV,
                                      "decrease",
                                    )
                                  }
                                  disabled={
                                    busy || amount <= 0
                                  }
                                  aria-label={`Decrease ${row.label} CV`}
                                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C9D2CC] bg-[#F9FBF9] text-[#344054] shadow-sm transition hover:border-[#16845B] hover:bg-[#EAF7EF] hover:text-[#16845B] disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  <Minus className="h-4 w-4" />
                                </button>

                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min="0"
                                  max={maximum}
                                  step="0.0001"
                                  value={
                                    amounts[row.allocationKey] ??
                                    String(row.fallbackCV)
                                  }
                                  disabled={busy}
                                  onChange={(
                                    event: ChangeEvent<HTMLInputElement>,
                                  ) =>
                                    updateAmount(
                                      row.allocationKey,
                                      event.target.value,
                                    )
                                  }
                                  aria-label={`New CV for ${row.label}`}
                                  className="h-9 min-w-0 flex-1 rounded-full border border-[#D0D5DD] bg-white px-2 text-center text-[12px] font-semibold tabular-nums text-[#202B23] outline-none transition focus:border-[#16845B] focus:ring-2 focus:ring-[#16845B]/10 disabled:bg-[#F2F4F7]"
                                />

                                <button
                                  type="button"
                                  onClick={() =>
                                    adjustAmount(
                                      row.allocationKey,
                                      row.fallbackCV,
                                      "increase",
                                    )
                                  }
                                  disabled={
                                    busy ||
                                    amount >= maximum ||
                                    remainingCV <= 0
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

                      {extraTcRows.length !== extraTcCount && (
                        <div className="border-t border-[#F2B8AF] py-3 text-[10px] text-[#B42318]">
                          The API reports {extraTcCount} Extra
                          TCs, but {extraTcRows.length} placement
                          records were returned. Refresh checkout
                          summary before continuing.
                        </div>
                      )}
                    </div>
                  )}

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

                {exceedsTotal && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2 rounded-lg bg-[#FFF2F0] p-3 text-[10px] text-[#B42318]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />

                    <span>
                      Total allocation cannot exceed available
                      CV ({formatCV(totalCV)} CV).
                    </span>
                  </div>
                )}

                {!allocationBalanced && !exceedsTotal && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF8E8] p-3 text-[10px] text-[#946200]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />

                    <span>
                      Allocate the remaining{" "}
                      {formatCV(Math.max(0, remainingCV))} CV
                      before continuing.
                    </span>
                  </div>
                )}

                {!extraTcEntitlementValid && hasExtraTc && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF2F0] p-3 text-[10px] text-[#B42318]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />

                    <span>
                      Extra TC entitlement does not match the
                      backend allocation plan. Refresh checkout
                      summary.
                    </span>
                  </div>
                )}

                {duplicatePlacement && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF2F0] p-3 text-[10px] text-[#B42318]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />

                    <span>
                      Duplicate placement detected. Each Extra
                      TC must use a unique BA ID and side.
                    </span>
                  </div>
                )}

                {occupiedPlacement && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF2F0] p-3 text-[10px] text-[#B42318]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />

                    <span>
                      This placement side is already assigned
                      to another Extra TC. Select an unoccupied
                      side.
                    </span>
                  </div>
                )}

                {!placementComplete && hasExtraTc && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF8E8] p-3 text-[10px] text-[#946200]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />

                    <span>
                      Complete the placement parent and
                      Left/Right side for every Extra TC.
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
                          {blockingMessages.map(
                            (message, index) => (
                              <li key={`${message}-${index}`}>
                                {message}
                              </li>
                            ),
                          )}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                {failedValidations.length > 0 && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg bg-[#FFF8E8] p-3 text-[10px] text-[#946200]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />

                    <span>
                      Backend validations pending:{" "}
                      {failedValidations.join(", ")}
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
              Back to cart
            </button>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
              {/* SKIP BUTTON */}

              {!previewUnavailable && (
                <button
                  type="button"
                  onClick={handleSkip}
                  disabled={busy}
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-[#D0D5DD] bg-white px-4 text-[11px] font-semibold text-[#475467] transition hover:border-[#16845B] hover:bg-[#F5FBF7] hover:text-[#16845B] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Skip &amp; Continue to Payment
                </button>
              )}

              {/* CV ALLOCATION TOTAL */}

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

              {/* CONTINUE WITH CV */}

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

                      {isUpdatingCV
                        ? "Updating CV..."
                        : "Redirecting to checkout..."}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Continue to checkout
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* FULL-SCREEN REDIRECTION LOADER */}

      {isContinuing && (
        <div
          className="fixed inset-0 flex items-center justify-center bg-[#101828]/85 px-5 py-8 backdrop-blur-md"
          style={{
            zIndex: MODAL_Z_INDEX + 1,
          }}
          role="status"
          aria-live="assertive"
          aria-label="Redirecting to checkout"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-white p-7 text-center shadow-[0_24px_90px_rgba(0,0,0,0.4)] sm:p-9">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF7EF]">
              <Loader2 className="h-8 w-8 animate-spin text-[#16845B]" />
            </div>

            <h3 className="mt-5 text-[18px] font-semibold text-[#17211B]">
              {isUpdatingCV
                ? "Updating your CV allocation"
                : "Preparing your checkout"}
            </h3>

            <p className="mt-2 text-[12px] leading-6 text-[#667085]">
              {isUpdatingCV
                ? "Please wait while we securely save your CV allocation."
                : "Please wait while we redirect you to the payment step."}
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
