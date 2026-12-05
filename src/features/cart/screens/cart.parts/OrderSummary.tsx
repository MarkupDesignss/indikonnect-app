"use client";

import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BadgePercent,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  Truck,
} from "lucide-react";

import {
  CheckoutSummaryData,
  CouponListItem,
  formatPoints,
  formatPrice,
} from "@/features/cart/screens/cart.parts/support";

import { TaxBreakdownPopup } from "@/features/cart/screens/cart.parts/TaxBreakdownPopup";

interface OrderSummaryProps {
  summaryData?: CheckoutSummaryData;
  /** Pass the summary query's isLoading/isFetching value here. */
  isLoadingSummary?: boolean;
  /** Optional: true only when a valid delivery address is selected. */
  hasDeliveryAddress?: boolean;
  fallbackSubtotal: number;
  fallbackSavings: number;
  itemCount: number;
  isCheckingStock: boolean;
  unavailableCount: number;
  onCheckout: () => void;
  couponInput: string;
  setCouponInput: (value: string) => void;
  appliedCoupon: string | null;
  onApplyCoupon: (codeOverride?: string) => void;
  onRemoveCoupon: () => void;
  isApplyingCoupon: boolean;
  coupons: CouponListItem[];
  isLoadingCoupons: boolean;
  showCouponList: boolean;
  setShowCouponList: (value: boolean) => void;
  isDistributor: boolean;
  totalCommission: number;
  /** Optional label passed by CartPage after reading ignite_cv_preview. */
  checkoutButtonLabel?: string;
}

type AnyRecord = Record<string, any>;

const toAmount = (value: unknown): number => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string") return 0;

  const parsed = Number(value.replace(/[₹,\s]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const getTaxRate = (value: unknown): number => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string") return 0;

  const parsed = Number(value.replace(/[^\d.]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

function getInclusiveTax(grossValue: number, rate: number) {
  if (grossValue <= 0 || rate <= 0) {
    return { taxableValue: grossValue, taxAmount: 0 };
  }

  // Checkout display rule requested:
  // GST = the API tax rate % of the displayed product price.
  // Example: 3,450 x 18% = 621; taxable amount = 3,450 - 621 = 2,829.
  const taxAmount = roundMoney((grossValue * rate) / 100);
  return {
    taxableValue: roundMoney(grossValue - taxAmount),
    taxAmount,
  };
}

function getProductGrossValue(product: AnyRecord): number {
  const directAmount = [
    product.line_total_after_tax,
    product.gross_amount,
    product.gross_value,
    product.total_amount,
    product.line_total,
    product.total_price,
    product.amount,
  ].find((value) => value !== null && value !== undefined && value !== "");

  if (directAmount !== undefined) return toAmount(directAmount);

  const unitPrice = toAmount(
    product.unit_price ??
      product.product_price ??
      product.sale_price ??
      product.price,
  );
  if (unitPrice > 0) {
    const quantity = toAmount(product.quantity ?? product.qty ?? 1) || 1;
    return roundMoney(unitPrice * quantity);
  }

  // Last-resort fallback for APIs that return only the amount field used for
  // their tax calculation. A rate, when present, is still applied below.
  return toAmount(product.taxable_value ?? product.taxable_amount);
}

function buildDisplaySummary(summaryData: CheckoutSummaryData) {
  const source = summaryData as AnyRecord;
  const sourceSubtotal = toAmount(source.subtotal);

  const productTaxSource = source.product_tax_breakdown;
  const productEntries: Array<[string, AnyRecord]> = Array.isArray(
    productTaxSource,
  )
    ? productTaxSource.map((item: AnyRecord, index: number) => [
        String(index),
        item,
      ])
    : (Object.entries(productTaxSource ?? {}) as Array<[string, AnyRecord]>);

  // Recalculate GST from each product's displayed gross price and API rate.
  // An API tax_amount may contain a differently calculated value, so it is
  // used only when no tax rate is supplied for that product.
  const normalizedProductEntries = productEntries.map(([key, product]) => {
    const grossValue = getProductGrossValue(product);
    const rate = getTaxRate(
      product.tax_rate ??
        product.gst_rate ??
        product.tax_percentage ??
        product.rate ??
        product.tax_category,
    );
    const apiTax = toAmount(product.tax_amount);

    const calculated =
      rate > 0
        ? getInclusiveTax(grossValue, rate)
        : apiTax > 0
          ? {
              taxableValue: roundMoney(Math.max(0, grossValue - apiTax)),
              taxAmount: apiTax,
            }
          : { taxableValue: grossValue, taxAmount: 0 };

    return [
      key,
      {
        ...product,
        tax_rate: rate || product.tax_rate,
        taxable_value: calculated.taxableValue,
        taxable_amount: calculated.taxableValue,
        tax_amount: calculated.taxAmount,
        // Keep the API's displayed gross product price unchanged.
        line_total_after_tax: grossValue,
      },
    ] as [string, AnyRecord];
  });

  const normalizedProductTaxBreakdown = Object.fromEntries(
    normalizedProductEntries,
  );
  const productTaxTotal = roundMoney(
    normalizedProductEntries.reduce(
      (total, [, product]) => total + toAmount(product.tax_amount),
      0,
    ),
  );
  const productTaxableTotal = roundMoney(
    normalizedProductEntries.reduce(
      (total, [, product]) => total + toAmount(product.taxable_value),
      0,
    ),
  );
  const productGrossTotal = roundMoney(
    normalizedProductEntries.reduce(
      (total, [, product]) => total + toAmount(product.line_total_after_tax),
      0,
    ),
  );

  const sourceCategories = Array.isArray(source.tax_by_category)
    ? source.tax_by_category
    : [];

  const normalizedCategories = sourceCategories.map((category: AnyRecord) => {
    const categoryName = String(
      category.category ?? category.tax_category ?? category.tax_name ?? "",
    ).toLowerCase();
    const categoryRate = getTaxRate(
      category.rate ??
        category.tax_rate ??
        category.gst_rate ??
        category.tax_percentage,
    );

    const matchingProducts = normalizedProductEntries
      .filter(([, product]) => {
        const productCategory = String(
          product.tax_category ?? product.tax_name ?? "",
        ).toLowerCase();
        const productRate = getTaxRate(product.tax_rate ?? product.rate);
        return (
          (categoryName &&
            productCategory &&
            categoryName === productCategory) ||
          (categoryRate > 0 && productRate === categoryRate)
        );
      })
      .map(([, product]) => product);

    if (matchingProducts.length > 0) {
      const taxableValue = roundMoney(
        matchingProducts.reduce(
          (sum, product) => sum + toAmount(product.taxable_value),
          0,
        ),
      );
      const taxAmount = roundMoney(
        matchingProducts.reduce(
          (sum, product) => sum + toAmount(product.tax_amount),
          0,
        ),
      );
      const grossValue = roundMoney(taxableValue + taxAmount);

      return {
        ...category,
        gross_amount: grossValue,
        taxable_amount: taxableValue,
        taxable_value: taxableValue,
        tax_amount: taxAmount,
        total_tax: taxAmount,
      };
    }

    const rate = categoryRate;
    const explicitGross =
      category.gross_amount ??
      category.gross_value ??
      category.total_amount ??
      category.line_total ??
      category.amount;

    // For a single tax slab, the checkout subtotal is the gross product
    // amount. Otherwise fall back to the category's supplied amount.
    const categoryBase = toAmount(
      category.taxable_amount ?? category.taxable_value,
    );
    const grossValue =
      explicitGross !== null &&
      explicitGross !== undefined &&
      explicitGross !== ""
        ? toAmount(explicitGross)
        : sourceCategories.length === 1 && sourceSubtotal > 0
          ? sourceSubtotal
          : rate > 0 && categoryBase > 0
            ? roundMoney(categoryBase / (1 - rate / 100))
            : categoryBase;

    const calculated = getInclusiveTax(grossValue, rate);
    return {
      ...category,
      gross_amount: grossValue,
      taxable_amount: calculated.taxableValue,
      taxable_value: calculated.taxableValue,
      tax_amount: calculated.taxAmount || toAmount(category.tax_amount),
      total_tax: calculated.taxAmount || toAmount(category.tax_amount),
    };
  });

  const categoryTaxTotal = roundMoney(
    normalizedCategories.reduce(
      (total: number, category: AnyRecord) =>
        total + toAmount(category.tax_amount),
      0,
    ),
  );
  const categoryTaxableTotal = roundMoney(
    normalizedCategories.reduce(
      (total: number, category: AnyRecord) =>
        total + toAmount(category.taxable_amount),
      0,
    ),
  );

  // Product-level rates are the most precise. Category rates are the fallback
  // for APIs that do not return product_tax_breakdown. Trust API total_tax only
  // when no rate-based breakdown is available at either level.
  const apiTotalTax = toAmount(source.total_tax);
  const effectiveTaxTotal = roundMoney(
    productTaxTotal > 0
      ? productTaxTotal
      : categoryTaxTotal > 0
        ? categoryTaxTotal
        : apiTotalTax,
  );

  const taxableSubtotal = roundMoney(
    productEntries.length > 0 && productGrossTotal > 0
      ? productTaxableTotal
      : normalizedCategories.length > 0 && categoryTaxableTotal > 0
        ? categoryTaxableTotal
        : Math.max(0, sourceSubtotal - effectiveTaxTotal),
  );

  const normalizedTaxBreakdown = Array.isArray(source.tax_breakdown)
    ? source.tax_breakdown.map((row: AnyRecord) => {
        const matchedProduct = normalizedProductEntries.find(([, product]) => {
          const productName = String(product.product_name ?? "").toLowerCase();
          const rowName = String(row.product_name ?? "").toLowerCase();
          return productName && rowName && productName === rowName;
        })?.[1];

        return {
          ...row,
          taxable_value:
            toAmount(matchedProduct?.taxable_value) ||
            toAmount(row.taxable_value),
          taxable_amount:
            toAmount(matchedProduct?.taxable_value) ||
            toAmount(row.taxable_amount),
          tax_rate: matchedProduct?.tax_rate ?? row.tax_rate,
          tax_amount: matchedProduct
            ? toAmount(matchedProduct.tax_amount)
            : toAmount(row.tax_amount),
        };
      })
    : source.tax_breakdown;

  // Preserve the API grand total: only the displayed breakdown is reworked.
  const updatedGrandTotal = toAmount(source.grand_total);

  const updatedSummary = source.summary
    ? {
        ...source.summary,
        total_tax: effectiveTaxTotal,
        grand_total: toAmount(source.summary.grand_total),
        tax_breakdown: Array.isArray(source.summary.tax_breakdown)
          ? source.summary.tax_breakdown.map((row: AnyRecord) => {
              const match = (
                Array.isArray(normalizedTaxBreakdown)
                  ? normalizedTaxBreakdown
                  : []
              ).find(
                (item: AnyRecord) =>
                  String(item.product_name ?? "").toLowerCase() ===
                  String(row.product_name ?? "").toLowerCase(),
              );
              return {
                ...row,
                taxable_value:
                  toAmount(match?.taxable_value) || toAmount(row.taxable_value),
                taxable_amount:
                  toAmount(match?.taxable_amount) ||
                  toAmount(row.taxable_amount),
                tax_rate: match?.tax_rate ?? row.tax_rate,
                tax_amount:
                  toAmount(match?.tax_amount) || toAmount(row.tax_amount),
              };
            })
          : source.summary.tax_breakdown,
      }
    : source.summary;

  const displaySummary = {
    ...source,
    product_tax_breakdown: Array.isArray(productTaxSource)
      ? normalizedProductEntries.map(([, product]) => product)
      : normalizedProductTaxBreakdown,
    tax_by_category: normalizedCategories,
    tax_breakdown: normalizedTaxBreakdown,
    total_tax: effectiveTaxTotal,
    tax_summary: {
      ...(source.tax_summary ?? {}),
      total_product_tax: effectiveTaxTotal,
      total_tax: effectiveTaxTotal,
    },
    taxable_subtotal: taxableSubtotal,
    grand_total: updatedGrandTotal,
    summary: updatedSummary,
  };

  return {
    displaySummary: displaySummary as CheckoutSummaryData,
    effectiveTaxTotal,
    taxableSubtotal,
    updatedGrandTotal,
  };
}

export function OrderSummary(props: OrderSummaryProps) {
  const router = useRouter();

  const {
    summaryData,
    isLoadingSummary = false,
    hasDeliveryAddress,
    fallbackSubtotal,
    fallbackSavings,
    itemCount,
    isCheckingStock,
    unavailableCount,
    onCheckout,
    isDistributor,
    totalCommission,
    checkoutButtonLabel,
  } = props;

  // Never require a checkout quote just to render cart prices.
  const rawSummary = summaryData as AnyRecord | undefined;
  const isValidAmount = (value: unknown): boolean => {
    if (typeof value === "number") return Number.isFinite(value);
    if (typeof value !== "string") return false;
    const normalized = value.replace(/[₹,\s]/g, "");
    return normalized.length > 0 && Number.isFinite(Number(normalized));
  };
  const hasLoadedRequiredAmounts =
    isValidAmount(rawSummary?.subtotal) &&
    isValidAmount(rawSummary?.grand_total);

  // An explicit missing address invalidates any previous delivery quote.
  const quote =
    summaryData && hasLoadedRequiredAmounts && hasDeliveryAddress !== false
      ? buildDisplaySummary(summaryData)
      : undefined;
  const displaySummary = quote?.displaySummary;
  const hasQuote = !!quote;
  const isFinalQuote = hasQuote && !isLoadingSummary;
  const isUpdatingQuote =
    isLoadingSummary && (hasDeliveryAddress === true || hasQuote);
  const needsAddress = hasDeliveryAddress === false;
  const awaitingQuote = !isFinalQuote;

  const ignitePreview = hasQuote ? rawSummary?.ignite_cv_preview : undefined;
  const rawPreviewCV =
    ignitePreview?.total_cv ??
    ignitePreview?.summary?.total_cv ??
    ignitePreview?.base_product_cv ??
    ignitePreview?.summary?.base_product_cv ??
    0;
  const previewCV = Number(rawPreviewCV);
  const hasPositiveCV = Number.isFinite(previewCV) && previewCV > 0;

  const calculatedCheckoutButtonLabel = !isDistributor
    ? "Proceed to Checkout"
    : hasPositiveCV
      ? "Proceed to CV Allocation"
      : "Proceed to Payment";

  const resolvedCheckoutButtonLabel = awaitingQuote
    ? "Proceed to Checkout"
    : checkoutButtonLabel || calculatedCheckoutButtonLabel;

  // Without an address, allow the existing parent checkout flow to open
  // address selection. Once an address is selected, require a fresh quote.
  // The parent must still validate address, stock and quote before payment.
  const checkoutBlocked =
    itemCount <= 0 ||
    isCheckingStock ||
    unavailableCount > 0 ||
    (hasDeliveryAddress === true && !isFinalQuote) ||
    (hasQuote && isLoadingSummary);

  const handleProceedCheckout = () => {
    if (checkoutBlocked) return;
    onCheckout();
  };

  // Fallback subtotal comes from cart items, not the address-dependent API.
  // Do not claim it excludes GST unless the tax breakdown is available.
  const subtotal = quote?.taxableSubtotal ?? toAmount(fallbackSubtotal);
  const couponDiscount = toAmount(displaySummary?.coupon_discount ?? 0);

  const shippingCharge = toAmount(
    rawSummary?.shipping_cost ??
      rawSummary?.shipping_charge ??
      rawSummary?.delivery_charge ??
      rawSummary?.shipping ??
      0,
  );

  const serviceCharge = toAmount(
    rawSummary?.service_charge ??
      rawSummary?.serviceCharge ??
      rawSummary?.service_fee ??
      0,
  );

  const totalTax = quote?.effectiveTaxTotal ?? 0;
  const rawApiRoundOff =
    rawSummary?.round_off ??
    rawSummary?.roundoff ??
    rawSummary?.rounding_adjustment;
  const hasApiRoundOff =
    rawApiRoundOff !== null &&
    rawApiRoundOff !== undefined &&
    rawApiRoundOff !== "";
  const totalBeforeRoundOff = roundMoney(
    subtotal - couponDiscount + totalTax + shippingCharge + serviceCharge,
  );
  // Prefer the API's explicit round-off. Otherwise reconcile the displayed
  // lines to the API grand total without changing the amount sent to payment.
  const roundOff = roundMoney(
    hasApiRoundOff
      ? toAmount(rawApiRoundOff)
      : (quote?.updatedGrandTotal ?? totalBeforeRoundOff) - totalBeforeRoundOff,
  );
  const grandTotal = quote?.updatedGrandTotal ?? subtotal;
  const roundOffLabel =
    roundOff > 0
      ? `+${formatPrice(roundOff)}`
      : roundOff < 0
        ? `−${formatPrice(Math.abs(roundOff))}`
        : formatPrice(0);

  const hasCommission = isDistributor && totalCommission > 0;
  const hasShipping = shippingCharge > 0;
  const hasService = serviceCharge > 0;
  const shippingKnown =
    isFinalQuote &&
    isValidAmount(
      rawSummary?.shipping_cost ??
        rawSummary?.shipping_charge ??
        rawSummary?.delivery_charge ??
        rawSummary?.shipping,
    );
  const serviceKnown =
    isFinalQuote &&
    isValidAmount(
      rawSummary?.service_charge ??
        rawSummary?.serviceCharge ??
        rawSummary?.service_fee,
    );

  return (
    <section className="rounded-xl border border-[#E5E5E5] bg-white p-4 sm:p-5">
      {/* HEADER */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-[#171717]">
          Cart Summary
        </h2>
        <span className="rounded-full bg-[#F4F4F4] px-2.5 py-1 text-[10px] font-medium text-[#777]">
          {itemCount} {itemCount === 1 ? "item" : "items"}
        </span>
      </div>

      {/* COUPON SECTION: existing coupon controls can stay connected here. */}
      <div className="mb-3" />

      {/* PRICE BREAKDOWN */}
      <div className="space-y-2 text-[12px]">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#777]">
            {hasQuote ? "Subtotal (Excl. GST)" : "Cart Subtotal"}
          </span>
          <span className="font-medium text-[#282828]">
            {formatPrice(subtotal)}
          </span>
        </div>

        {couponDiscount > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#777]">
              Discount
              {displaySummary?.coupon?.code
                ? ` (${displaySummary?.coupon?.code})`
                : ""}
            </span>
            <span className="font-semibold text-[#28815C]">
              −{formatPrice(couponDiscount)}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1 text-[#777]">
            <Truck className="h-3 w-3" />
            Shipping Charge
          </span>
          <span
            className={`font-medium ${
              !shippingKnown
                ? "text-[#777] text-right"
                : hasShipping
                  ? "text-[#282828]"
                  : "text-[#28815C]"
            }`}
          >
            {!shippingKnown
              ? "Calculated at checkout"
              : hasShipping
                ? formatPrice(shippingCharge)
                : "FREE"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1 text-[#777]">
            <ShieldCheck className="h-3 w-3" />
            Service Charge
          </span>
          <span
            className={`font-medium ${
              !serviceKnown
                ? "text-[#777] text-right"
                : hasService
                  ? "text-[#282828]"
                  : "text-[#28815C]"
            }`}
          >
            {!serviceKnown
              ? "Calculated at checkout"
              : hasService
                ? formatPrice(serviceCharge)
                : "FREE"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1 text-[#777]">
            GST / Taxes
            {displaySummary && (
              <TaxBreakdownPopup summaryData={displaySummary} />
            )}
          </span>
          <span className="font-medium text-[#282828]">
            {hasQuote ? formatPrice(totalTax) : "Pending"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="text-[#777]">Round Off</span>
          <span
            className={`font-medium ${
              roundOff === 0 ? "text-[#777]" : "text-[#282828]"
            }`}
          >
            {hasQuote ? roundOffLabel : "Pending"}
          </span>
        </div>

        {fallbackSavings > 0 && couponDiscount === 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#777]">Your savings</span>
            <span className="font-semibold text-[#28815C]">
              −{formatPrice(fallbackSavings)}
            </span>
          </div>
        )}
      </div>

      {hasCommission && (
        <div className="mt-2 flex items-center justify-between rounded-lg bg-[#ECF9F1] px-2 py-1.5">
          <span className="flex items-center gap-1 text-[11.5px] font-semibold text-[#16845B]">
            <BadgePercent className="h-3 w-3" />
            Total Commission Value
          </span>
          <span className="text-[12px] font-bold text-[#16845B]">
            {formatPoints(totalCommission)}
          </span>
        </div>
      )}

      <div className="my-4 h-px bg-[#EBEBEB]" />

      {/* TOTAL PAYABLE */}
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold text-[#222]">
            {isFinalQuote ? "Total payable" : "Estimated total"}
          </p>
          <p className="mt-1 text-[10px] text-[#999]">
            {isFinalQuote
              ? "Including GST, shipping, service & round off"
              : hasQuote
                ? "Previous quote; final amount may change"
                : "Based on cart prices; final charges pending"}
          </p>
        </div>
        <p className="text-[22px] font-semibold tracking-[-0.04em] text-[#111]">
          {formatPrice(grandTotal)}
        </p>
      </div>

      {awaitingQuote && itemCount > 0 && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] p-3 text-[11px] leading-4 text-[#666]"
        >
          {isUpdatingQuote && !needsAddress && (
            <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
          )}
          <span>
            {needsAddress
              ? "Add a delivery address to calculate final charges."
              : isUpdatingQuote
                ? "Updating final charges. Your cart prices are still available."
                : hasDeliveryAddress === true
                  ? "Final charges are unavailable. Refresh the quote before checkout."
                  : "Final charges will be confirmed during checkout."}
          </span>
        </div>
      )}

      {unavailableCount > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#F1C8C4] bg-[#FFF2F1] p-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B64339]" />
          <div>
            <p className="text-[11px] font-semibold text-[#B64339]">
              {unavailableCount}{" "}
              {unavailableCount === 1 ? "item is" : "items are"} out of stock
            </p>
            <p className="mt-0.5 text-[10px] leading-4 text-[#8A4A44]">
              Remove unavailable items to continue checkout.
            </p>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={handleProceedCheckout}
        disabled={checkoutBlocked}
        aria-busy={isCheckingStock}
        aria-label={resolvedCheckoutButtonLabel}
        className="flex h-[46px] w-full items-center justify-center gap-2 rounded-md bg-[#171717] px-4 text-[12px] font-semibold text-white transition hover:bg-[#373737] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isCheckingStock ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Preparing checkout...
          </>
        ) : (
          <>
            {resolvedCheckoutButtonLabel}
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => router.push("/products")}
        className="mx-auto mt-4 flex items-center gap-2 text-[11px] font-medium text-[#707070] transition hover:text-[#111]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Continue Shopping
      </button>

      <div className="mt-5 flex items-center justify-center gap-2 border-t border-[#EFEFEF] pt-4 text-[10px] text-[#8B8B8B]">
        <ShieldCheck className="h-4 w-4" strokeWidth={1.7} />
        Secure checkout
      </div>
    </section>
  );
}
