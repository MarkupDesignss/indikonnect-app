"use client";

import Image from "next/image";
import {
  AlertTriangle,
  BadgePercent,
  Package,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  CheckoutSummaryData,
  GatewayBrandIcon,
  PaymentGatewayOption,
  allowsPurchaseWithoutStock,
  formatPoints,
  formatPrice,
  getItemImage,
  normalizeSummaryItems,
} from "@/features/checkout/screens/CheckoutPage.parts/support";
import { TaxBreakdownPopup } from "@/features/checkout/screens/CheckoutPage.parts/TaxBreakdownPopup";
import { PlaceOrderButton } from "@/features/checkout/screens/CheckoutPage.parts/PlaceOrderButton";

// ─────────────────────────────────────────────────────────────────────────────
// TAX HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Checkout display calculation:
 * The API product line amount is treated as the displayed product price.
 * Apply the API tax rate directly to that amount, show the tax separately,
 * and show the remaining amount as Product Price (Excl. GST).
 *
 * Example: ₹3,450 at 18%
 * GST       = round(3450 * 18 / 100) = ₹621
 * Taxable   = 3450 - 621              = ₹2,829
 * Product total remains ₹3,450.
 */
const toAmount = (...values: unknown[]): number | null => {
  for (const value of values) {
    if (value === null || value === undefined || value === "") continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};

const getTaxRate = (value: unknown): number => {
  if (value === null || value === undefined || value === "") return 0;
  const parsed = Number.parseFloat(String(value).replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const roundMoney = (value: number): number => Math.round(value);

/** Always render the Indian Rupee symbol before the formatted amount.
 * formatPrice may already include ₹, so remove an existing prefix first.
 */
const formatRupees = (value: number | string | null | undefined): string => {
  const formatted = String(formatPrice(value as number)).trim();
  const isNegative = /^[-−]/.test(formatted) || Number(value) < 0;
  const amount = formatted
    .replace(/^[-−]\s*/, "")
    .replace(/^(?:₹|Rs\.?|INR)\s*/i, "");
  return `${isNegative ? "−" : ""}₹${amount}`;
};

type TaxLine = Record<string, any>;

const getReportedLineTax = (line: TaxLine): number => {
  const components =
    Number(line.cgst ?? 0) +
    Number(line.sgst ?? 0) +
    Number(line.igst ?? 0);
  const candidates = [line.tax_amount, line.total_tax, components]
    .map((value) => Number(value ?? 0))
    .filter((value) => Number.isFinite(value) && value > 0);
  return candidates.length ? Math.max(...candidates) : 0;
};

/**
 * Returns a display-only copy of the API summary with tax calculated from the
 * API rate using the checkout display rule. Product line totals and grand_total
 * remain unchanged; only the tax breakdown used in the UI is normalized.
 */
function getTaxAdjustedSummary(
  summaryData: CheckoutSummaryData,
): CheckoutSummaryData {
  const source = summaryData as CheckoutSummaryData & Record<string, any>;
  const productBreakdown = source.product_tax_breakdown;
  const breakdownEntries = productBreakdown
    ? Object.entries(productBreakdown) as Array<[string, TaxLine]>
    : [];
  const itemEntries: Array<[string, TaxLine]> = Array.isArray(source.items)
    ? source.items.map((item: TaxLine, index: number) => [String(index), item])
    : [];

  // Prefer the detailed product tax response; use items only when it is absent.
  let sourceLines: Array<{ key: string; line: TaxLine }> = breakdownEntries.length
    ? breakdownEntries.map(([key, line]) => ({ key, line }))
    : itemEntries.map(([key, line]) => ({ key, line }));

  // Some checkout responses provide only category-level tax data.
  const categoryRows: TaxLine[] = Array.isArray(source.tax_by_category)
    ? source.tax_by_category
    : [];
  if (sourceLines.length === 0 && categoryRows.length > 0) {
    sourceLines = categoryRows.map((line, index) => ({
      key: `category-${index}`,
      line: {
        ...line,
        product_name: line.category,
        tax_category: line.category,
        tax_rate: line.rate,
        line_total_after_tax: line.taxable_amount,
      },
    }));
  }

  const productReportedTax = breakdownEntries.reduce(
    (sum, [, line]) => sum + getReportedLineTax(line),
    0,
  );
  const itemReportedTax = !breakdownEntries.length
    ? itemEntries.reduce((sum, [, line]) => sum + getReportedLineTax(line), 0)
    : 0;
  const categoryReportedTax = categoryRows.reduce(
    (sum, row) => sum + getReportedLineTax(row),
    0,
  );
  const apiTotalTax = Number(source.total_tax ?? 0);
  const reportedTax = Math.max(
    productReportedTax,
    itemReportedTax,
    categoryReportedTax,
    Number.isFinite(apiTotalTax) && apiTotalTax > 0 ? apiTotalTax : 0,
  );

  // Prefer the API tax rates whenever product/category lines include them.
  // If no rate is available, retain the tax amount already supplied by the API.
  const hasTaxRates = sourceLines.some(({ line }) =>
    getTaxRate(line.tax_rate ?? line.rate) > 0,
  );

  if (!hasTaxRates) {
    return reportedTax > 0
      ? ({ ...summaryData, total_tax: roundMoney(reportedTax) } as CheckoutSummaryData)
      : summaryData;
  }

  const grossLines = sourceLines.map(({ key, line }) => {
    const quantity = Math.max(1, Number(line.quantity || 1));
    const gross = toAmount(
      line.line_total_after_tax,
      line.line_total,
      line.total_amount,
      line.unit_price !== undefined
        ? Number(line.unit_price) * quantity
        : null,
      line.taxable_value,
      line.taxable_amount,
    );
    return {
      key,
      line,
      gross: Math.max(0, gross ?? 0),
      rate: getTaxRate(line.tax_rate ?? line.rate),
      category: String(
        line.tax_category ?? line.category ?? "GST",
      ),
    };
  });

  const grossTotal = grossLines.reduce((sum, line) => sum + line.gross, 0);
  if (grossTotal <= 0 || !grossLines.some((line) => line.rate > 0)) {
    return summaryData;
  }

  // The coupon is displayed as its own deduction below the product subtotal.
  // Calculate tax against the original displayed product line amount so the
  // visible rows reconcile as taxable product + tax - discount + charges.
  const calculatedLines = grossLines.map((entry) => {
    const grossInclusive = roundMoney(entry.gross);
    const taxAmount = entry.rate > 0
      ? roundMoney((grossInclusive * entry.rate) / 100)
      : 0;
    const taxableValue = Math.max(0, grossInclusive - taxAmount);

    return {
      ...entry,
      grossInclusive,
      taxAmount,
      taxableValue,
    };
  });

  const totalCalculatedTax = calculatedLines.reduce(
    (sum, line) => sum + line.taxAmount,
    0,
  );

  if (totalCalculatedTax <= 0) return summaryData;

  // Group products under the same GST category/rate for the popup.
  const groupedTaxes = new Map<string, TaxLine>();
  calculatedLines.forEach((line) => {
    const groupKey = `${line.category.toLowerCase()}|${line.rate}`;
    const existing = groupedTaxes.get(groupKey);
    if (existing) {
      existing.taxable_amount += line.taxableValue;
      existing.tax_amount += line.taxAmount;
    } else {
      groupedTaxes.set(groupKey, {
        category: line.category,
        rate: line.rate,
        taxable_amount: line.taxableValue,
        tax_amount: line.taxAmount,
        // Do not invent a CGST/SGST/IGST split; the API has not supplied
        // the place-of-supply classification needed to determine it.
        cgst: 0,
        sgst: 0,
        igst: 0,
        is_gst: String(line.category).toUpperCase().includes("GST"),
      });
    }
  });

  const adjustedProductBreakdown = breakdownEntries.length
    ? Object.fromEntries(
        breakdownEntries.map(([key, original]) => {
          const calculated = calculatedLines.find((line) => line.key === key);
          if (!calculated) return [key, original];
          return [
            key,
            {
              ...original,
              taxable_value: calculated.taxableValue,
              tax_amount: calculated.taxAmount,
              total_tax: calculated.taxAmount,
              line_total_after_tax: calculated.grossInclusive,
            },
          ];
        }),
      )
    : productBreakdown;

  const adjustedItems = Array.isArray(source.items)
    ? source.items.map((item: TaxLine, index: number) => {
        const matching = calculatedLines.find(
          (line) =>
            Number(line.line.product_id ?? 0) === Number(item.product_id ?? 0) &&
            (item.product_id !== undefined || line.key === String(index)),
        ) ?? calculatedLines[index];

        if (!matching) return item;
        return {
          ...item,
          taxable_value: matching.taxableValue,
          tax_amount: matching.taxAmount,
          total_tax: matching.taxAmount,
          cgst: Number(item.cgst ?? 0),
          sgst: Number(item.sgst ?? 0),
          igst: Number(item.igst ?? 0),
        };
      })
    : source.items;

  const adjustedTaxBreakdown = calculatedLines.map((line, index) => {
    const existing = Array.isArray(source.tax_breakdown)
      ? source.tax_breakdown.find((entry: TaxLine) =>
          String(entry.product_name ?? "") === String(line.line.product_name ?? ""),
        ) ?? source.tax_breakdown[index]
      : undefined;

    return {
      ...(existing ?? {}),
      product_name: line.line.product_name ?? existing?.product_name ?? line.category,
      tax_category: line.category,
      rate: line.rate,
      taxable_value: line.taxableValue,
      taxable_amount: line.taxableValue,
      tax_amount: line.taxAmount,
      total_tax: line.taxAmount,
      shipping_charge_per_unit:
        line.line.shipping_charge_per_unit ?? existing?.shipping_charge_per_unit ?? 0,
      total_shipping_charge:
        line.line.total_shipping_charge ?? existing?.total_shipping_charge ?? 0,
      service_charge_per_unit:
        line.line.service_charge_per_unit ?? existing?.service_charge_per_unit ?? 0,
      total_service_charge:
        line.line.total_service_charge ?? existing?.total_service_charge ?? 0,
      cgst: Number(existing?.cgst ?? line.line.cgst ?? 0),
      sgst: Number(existing?.sgst ?? line.line.sgst ?? 0),
      igst: Number(existing?.igst ?? line.line.igst ?? 0),
    };
  });

  const originalTaxSummary = source.tax_summary ?? {};
  const gstTax = calculatedLines
    .filter((line) => String(line.category).toUpperCase().includes("GST"))
    .reduce((sum, line) => sum + line.taxAmount, 0);
  const otherTax = totalCalculatedTax - gstTax;

  const adjustedSummary = source.summary
    ? {
        ...source.summary,
        total_tax: totalCalculatedTax,
        product_gst_18:
          Number(source.summary.product_gst_18 ?? 0) ||
          (calculatedLines.some((line) => line.rate === 18) ? gstTax : 0),
        product_other_tax: otherTax,
        tax_breakdown: adjustedTaxBreakdown,
      }
    : source.summary;

  return {
    ...summaryData,
    total_tax: totalCalculatedTax,
    // Keep API payable totals untouched; tax is being split out for display
    // from the existing product amount, not added to the amount again.
    subtotal_after_discount_and_tax: summaryData.subtotal_after_discount_and_tax,
    grand_total: summaryData.grand_total,
    items: adjustedItems ?? summaryData.items,
    product_tax_breakdown: adjustedProductBreakdown,
    tax_by_category: Array.from(groupedTaxes.values()),
    tax_breakdown: adjustedTaxBreakdown,
    ...(source.tax_summary
      ? {
          tax_summary: {
            ...originalTaxSummary,
            gst_18_percent: Number(originalTaxSummary.gst_18_percent ?? 0) ||
              (calculatedLines.some((line) => line.rate === 18) ? gstTax : 0),
            other_tax: otherTax,
            total_product_tax: totalCalculatedTax,
          },
        }
      : {}),
    ...(adjustedSummary ? { summary: adjustedSummary } : {}),
  } as CheckoutSummaryData;
}

// ─────────────────────────────────────────────────────────────────────────────
// Cart summary
// ─────────────────────────────────────────────────────────────────────────────

export function CartSummary({
  summaryData,
  userRole,
  loading,
  onPlaceOrder,
  isSubmitting,
  disabled,
  unavailableProductIds,
  checkoutType,
  selectedGateway,
  gatewayLoading,
  retryMode = false,
  retryOrderReference = "",
  onExitPayment,
  cartLines,
}: {
  summaryData?: CheckoutSummaryData;
  userRole: string;
  loading: boolean;
  onPlaceOrder: () => void;
  isSubmitting: boolean;
  disabled: boolean;
  unavailableProductIds: Set<number>;
  checkoutType: "cart" | "buy_now";
  selectedGateway: PaymentGatewayOption;
  gatewayLoading: boolean;
  retryMode?: boolean;
  retryOrderReference?: string;
  onExitPayment: () => void;
  cartLines: any[];
}) {
  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E6ECE8] bg-white p-4 shadow-[0_14px_40px_-32px_rgba(15,45,30,0.25)]">
        <div className="animate-pulse space-y-4">
          <div className="h-5 w-1/2 rounded bg-[#EEEEEC]" />
          <div className="h-16 rounded-xl bg-[#EEEEEC]" />
          <div className="h-16 rounded-xl bg-[#EEEEEC]" />
          <div className="h-10 rounded-xl bg-[#EEEEEC]" />
          <div className="h-4 rounded bg-[#EEEEEC]" />
          <div className="h-4 rounded bg-[#EEEEEC]" />
          <div className="h-12 rounded-xl bg-[#EEEEEC]" />
        </div>
      </div>
    );
  }

  if (!summaryData) {
    return (
      <div className="rounded-2xl border border-[#E6ECE8] bg-white p-8">
        <p className="text-center text-[13px] text-[#777777]">
          Order summary unavailable. Please check your cart or refresh the page.
        </p>
        <button
          type="button"
          onClick={onPlaceOrder}
          className="mt-4 w-full rounded-lg bg-[#173E2B] px-4 py-3 text-sm font-semibold text-white"
        >
          Check checkout requirements
        </button>
      </div>
    );
  }

  // Use the API tax rates for the displayed GST amount and popup breakdown.
  // Product line prices and the API grand total remain unchanged.
  const displaySummaryData = getTaxAdjustedSummary(summaryData);
  const items = normalizeSummaryItems(displaySummaryData, cartLines);

  const productGrossAmount = Math.max(
    0,
    toAmount(
      summaryData.subtotal,
      items.reduce((sum, item) => sum + Number(item.line_total || 0), 0),
    ) ?? 0,
  );
  const productTaxAmount = Math.max(
    0,
    Number(displaySummaryData.total_tax ?? 0) || 0,
  );
  const productTaxableAmount = Math.max(
    0,
    productGrossAmount - productTaxAmount,
  );
  const couponDiscount = Math.max(0, Number(summaryData.coupon_discount ?? 0) || 0);
  const shippingCharge = Math.max(
    0,
    Number(
      (summaryData as any).shipping_cost ??
        (summaryData as any).shipping_charge ??
        (summaryData as any).delivery_charge ??
        0,
    ) || 0,
  );
  const serviceCharge = Math.max(
    0,
    Number(
      (summaryData as any).service_charge ??
        (summaryData as any).service_fee ??
        0,
    ) || 0,
  );
  const grandTotalAmount = Math.max(0, Number(summaryData.grand_total ?? 0) || 0);
  const amountBeforeRoundOff =
    productTaxableAmount - couponDiscount + productTaxAmount + shippingCharge + serviceCharge;
  const roundOffAmountRaw = grandTotalAmount - amountBeforeRoundOff;
  const roundOffAmount = Math.abs(roundOffAmountRaw) < 0.005
    ? 0
    : Math.round(roundOffAmountRaw * 100) / 100;

  const isDistributor = userRole === "distributor";

  const itemsCommissionSum = items.reduce((acc, item) => {
    const perItem = Number(
      item.commission_total ??
        (item.commission_value !== null && item.commission_value !== undefined
          ? Number(item.commission_value) * Number(item.quantity || 1)
          : 0),
    );

    return acc + (Number.isFinite(perItem) ? perItem : 0);
  }, 0);

  const apiTotalCommissionRaw =
    summaryData.total_commission ??
    (summaryData as any).total_commission_value ??
    (summaryData as any).commission_total ??
    (summaryData as any).total_commission_amount;

  const apiTotalCommission = Number(apiTotalCommissionRaw ?? NaN);

  const totalCommission = Number.isFinite(apiTotalCommission)
    ? apiTotalCommission
    : itemsCommissionSum;

  const hasCommission = isDistributor && Number.isFinite(totalCommission);

  const hasUnavailable =
    !retryMode &&
    items.some(
      (item) =>
        !allowsPurchaseWithoutStock(item.allowed_purchsed) &&
        unavailableProductIds.has(item.product_id),
    );

  // Keep the existing submit behaviour; the parent handles validation state.
  const buttonDisabled = isSubmitting;

  return (
    <div className="rounded-2xl border border-[#E4EBE6] bg-white shadow-[0_16px_45px_-32px_rgba(15,45,30,0.28)]">
      {retryMode && (
        <div className="rounded-t-2xl border-b border-[#F2D9B8] bg-gradient-to-r from-[#FFF8ED] to-white px-4 py-3.5 sm:px-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF0D9] text-[#A65A11]">
              <AlertTriangle className="h-4.5 w-4.5" />
            </span>

            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold tracking-[-0.03em] text-[#392B1C]">
                Payment pending
              </h2>
              <p className="mt-1 text-[11px] leading-5 text-[#806B55]">
                Your previous payment was cancelled or not completed. Retry
                payment for this order without placing a new order.
              </p>
            </div>
          </div>
        </div>
      )}

      <div
        className={`${retryMode ? "" : "rounded-t-2xl"} border-b border-[#EDF1EE] bg-gradient-to-r from-[#F6FBF7] to-white px-4 py-2.5 sm:px-5`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.03em] text-[#16241B]">
              Order Summary
            </h2>
            <p className="mt-0.5 text-[11px] text-[#7B877F]">
              {retryMode
                ? "Review your items before retrying payment"
                : "Review your items before placing the order"}
            </p>
          </div>

          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#16845B] shadow-sm ring-1 ring-[#E4EBE6]">
            <Package className="h-4 w-4" />
          </div>
        </div>
      </div>

      <div
        className={`space-y-3 px-4 py-2.5 sm:px-5 ${
          items.length > 5
            ? "max-h-[320px] overflow-y-auto overscroll-contain pr-2"
            : ""
        }`}
      >
        {items.length > 0 ? (
          items.map((item, index) => {
            const imageUrl = getItemImage(item);

            const isUnavailable =
              !retryMode &&
              !allowsPurchaseWithoutStock(item.allowed_purchsed) &&
              unavailableProductIds.has(item.product_id);

            const perUnitCommission = Number(item.commission_value ?? 0);
            const lineCommission = Number(
              item.commission_total ??
                (Number.isFinite(perUnitCommission)
                  ? perUnitCommission * Number(item.quantity || 1)
                  : 0),
            );

            const showCommission =
              isDistributor &&
              !retryMode &&
              Number.isFinite(lineCommission) &&
              lineCommission > 0;

            return (
              <div
                key={`${item.product_id}-${item.variant_id ?? "none"}-${index}`}
                className={`flex items-start gap-3 ${
                  isUnavailable ? "opacity-70" : ""
                }`}
              >
                <div className="relative mt-0.5 h-[42px] w-[42px] shrink-0">
                  <div className="relative h-full w-full overflow-hidden rounded-lg border border-[#E9EEEA] bg-[#F8FAF8]">
                    {imageUrl ? (
                      <Image
                        src={imageUrl}
                        alt={item.product_name || "Product"}
                        fill
                        sizes="42px"
                        className="object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Package className="h-4 w-4 text-[#999999]" />
                      </div>
                    )}

                    {isUnavailable && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                        <span className="rounded bg-white px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#B64339]">
                          OOS
                        </span>
                      </div>
                    )}
                  </div>

                  <span className="absolute -right-[5px] -top-[6px] flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#173E2B] px-1 text-[10px] font-semibold text-white ring-2 ring-white">
                    {item.quantity}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[12px] font-medium leading-[16px] text-[#222922]">
                    {item.product_name}
                  </p>

                  {showCommission && (
                    <div className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-[#ECF9F1] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#16845B]">
                      <BadgePercent className="h-3 w-3" />
                      CV {formatPoints(lineCommission)} pts
                    </div>
                  )}

                  {isUnavailable && (
                    <p className="mt-1 text-[10px] font-semibold text-[#B64339]">
                      {checkoutType === "buy_now"
                        ? "Out of stock — choose an available quantity"
                        : "Out of stock — update your cart"}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-col items-end justify-between self-stretch">
                  <p className="shrink-0 text-[13px] font-semibold text-[#1D2921]">
                    {formatRupees(item.line_total)}
                  </p>
                </div>
              </div>
            );
          })
        ) : (
          <p className="py-3 text-center text-[12px] text-[#777777]">
            No products in your cart
          </p>
        )}
      </div>

      <div className="space-y-1 border-t border-[#E8EEE9] px-4 py-2.5 sm:px-5">
        {/* Product price excluding the tax portion */}
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-[#667168]">
            Product Price (Excl. GST)
          </span>
          <span className="text-[12px] font-medium text-[#263329]">
            {formatRupees(productTaxableAmount)}
          </span>
        </div>

        {/* Coupon discount */}
        {couponDiscount > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-[#667168]">Discount</span>
            <span className="text-[12px] font-semibold text-[#28815C]">
              −{formatRupees(couponDiscount)}
            </span>
          </div>
        )}

        {/* GST / tax portion included in the displayed product price */}
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 text-[12px] text-[#667168]">
            GST (included)
            <TaxBreakdownPopup summaryData={displaySummaryData} />
          </span>
          <span className="text-[12px] font-medium text-[#263329]">
            {formatRupees(productTaxAmount)}
          </span>
        </div>

        {/* Shipping Charge */}
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-[#667168]">Shipping Charge</span>
          <span className="text-[12px] font-medium text-[#263329]">
            {formatRupees(shippingCharge)}
          </span>
        </div>

        {/* Service Charge */}
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-[#667168]">Service Charge</span>
          <span
            className={`text-[12px] font-medium ${
              serviceCharge === 0 ? "text-[#28815C]" : "text-[#263329]"
            }`}
          >
            {serviceCharge === 0 ? "FREE" : formatRupees(serviceCharge)}
          </span>
        </div>

        {/* Reconciliation adjustment against the API payable total */}
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-[#667168]">Round Off</span>
          <span className="text-[12px] font-medium text-[#263329]">
            {formatRupees(roundOffAmount)}
          </span>
        </div>

        {hasCommission && (
          <div className="mt-1 flex items-center justify-between rounded-lg bg-[#ECF9F1] px-2 py-1.5">
            <span className="flex items-center gap-1 text-[11.5px] font-semibold text-[#16845B]">
              <BadgePercent className="h-3 w-3" />
              Total CV (Commission Points)
            </span>
            <span className="text-[12px] font-bold text-[#16845B]">
              {formatPoints(totalCommission)} pts
            </span>
          </div>
        )}
      </div>

      <div className="rounded-b-2xl border-t border-[#DEE7E0] bg-gradient-to-b from-white to-[#F8FBF8] px-4 pb-3 pt-2.5 sm:px-5">
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <div>
            <span className="block text-[14px] font-semibold text-[#263329]">
              Total payable
            </span>
            <span className="block text-[10px] text-[#89928B]">
              Including taxes and shipping
            </span>
          </div>

          <span className="text-[18px] font-semibold tracking-[-0.04em] text-[#17251B]">
            {formatRupees(summaryData.grand_total)}
          </span>
        </div>

        {hasUnavailable && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#F1C8C4] bg-[#FFF2F1] p-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B64339]" />

            <div>
              <p className="text-[12px] font-semibold text-[#B64339]">
                {checkoutType === "buy_now"
                  ? "This product is unavailable"
                  : "Some items are out of stock"}
              </p>

              <p className="mt-0.5 text-[11px] leading-4 text-[#8A4A44]">
                {checkoutType === "buy_now"
                  ? "This product is out of stock or the requested quantity is unavailable. Return to the product and select an available quantity."
                  : "Please return to your cart and remove unavailable items to continue."}
              </p>
            </div>
          </div>
        )}

        <div className="hidden lg:block">
          <PlaceOrderButton
            onClick={onPlaceOrder}
            isSubmitting={isSubmitting}
            gatewayLoading={gatewayLoading}
            disabled={buttonDisabled}
            total={summaryData.grand_total}
            retryMode={retryMode}
          />
        </div>

        {retryMode && (
          <button
            type="button"
            onClick={onExitPayment}
            disabled={isSubmitting}
            className="mt-2 hidden min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#D8E1DB] bg-white px-4 py-2.5 text-[12px] font-semibold text-[#405247] transition hover:border-[#AEBDB3] hover:bg-[#F7FAF8] disabled:cursor-not-allowed disabled:opacity-60 lg:flex"
          >
            <X className="h-4 w-4" />
            Exit Payment
          </button>
        )}

        <div className="mt-2.5 rounded-lg border border-[#E5ECE7] bg-white px-2.5 py-1.5">
          <div className="flex items-center justify-center gap-2">
            <GatewayBrandIcon
              icon={selectedGateway.icon}
              className={`h-3.5 w-3.5 shrink-0 ${
                selectedGateway.icon === "hdfc"
                  ? "text-[#B51F2B]"
                  : selectedGateway.icon === "razorpay"
                    ? "text-[#2457A7]"
                    : "text-[#2F65B8]"
              }`}
            />

            <p className="text-center text-[11px] text-[#748078]">
              Selected:{" "}
              <span className="font-semibold text-[#34443A]">
                {selectedGateway.title}
              </span>
              {selectedGateway.tag ? ` · ${selectedGateway.tag}` : ""}
            </p>
          </div>

          <p className="mt-0.5 flex items-center justify-center gap-1.5 text-[10px] text-[#748078]">
            <ShieldCheck className="h-3 w-3 text-[#16845B]" />
            Secure checkout · Encrypted payment
          </p>
        </div>
      </div>
    </div>
  );
}
