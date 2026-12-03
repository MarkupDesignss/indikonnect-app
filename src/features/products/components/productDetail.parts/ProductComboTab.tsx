
"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Gift } from "lucide-react";

import {
  PLACEHOLDER,
  formatINR,
} from "@/features/products/components/productDetail.parts/support";

import type { ProductDetailViewModel } from "./useProductDetail";

/* -------------------------------------------------------------------------- */
/* SHIPPING CHARGE HELPERS                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Get shipping charge for an individual combo product.
 *
 * Supported API fields:
 * shipping_charge
 * shippingCharge
 * product.shipping_charge
 */
const getShippingCharge = (item: any): number => {
  const candidates = [
    item?.shipping_charge,
    item?.shippingCharge,
    item?.product?.shipping_charge,
    item?.product?.shippingCharge,
    item?.apiProduct?.shipping_charge,
    item?.rawProduct?.shipping_charge,
  ];

  const value = candidates.find(
    (entry) =>
      entry !== undefined &&
      entry !== null &&
      entry !== ""
  );

  const shipping = Number(value ?? 0);

  return Number.isFinite(shipping)
    ? Math.max(0, shipping)
    : 0;
};

/**
 * FINAL DISPLAY PRICE FORMULA
 *
 * Final Price = Original Price - Shipping Charge
 *
 * Example:
 * Retail Price = 61,175
 * Shipping     =  1,500
 * Final Price  = 59,675
 *
 * BA Price     = 57,875
 * Shipping     =  1,500
 * Final BA     = 56,375
 *
 * Only display values are adjusted.
 * API objects and checkout calculations are untouched.
 */
const priceAfterShipping = (
  amount: unknown,
  shippingCharge: number
): number => {
  const originalPrice = Number(amount ?? 0);

  return Math.max(
    0,
    (Number.isFinite(originalPrice) ? originalPrice : 0) -
      shippingCharge
  );
};

/* -------------------------------------------------------------------------- */
/* PRODUCT COMBO TAB                                                          */
/* -------------------------------------------------------------------------- */

export default function ProductComboTab({
  comboItems,
  product,
  comboTotals,
  showBAPricing,
  gallery,
  openFullscreen,
  buildProductPath,
}: Pick<
  ProductDetailViewModel,
  | "comboItems"
  | "product"
  | "comboTotals"
  | "showBAPricing"
  | "gallery"
  | "openFullscreen"
  | "buildProductPath"
>) {
  /* ------------------------------------------------------------------------ */
  /* COMBO SUMMARY SHIPPING DEDUCTION                                         */
  /* ------------------------------------------------------------------------ */

  // Parent combo shipping charge.
  const comboShippingCharge = getShippingCharge(product);

  // Each individual product has its own shipping charge.
  const totalIndividualShipping = comboItems.reduce(
    (total, item: any) => {
      return total + getShippingCharge(item);
    },
    0
  );

  /**
   * Combo Price:
   * Original combo price - parent combo shipping.
   */
  const displayedComboPrice = comboTotals
    ? priceAfterShipping(
        comboTotals.comboPrice,
        comboShippingCharge
      )
    : 0;

  /**
   * If Bought Separately:
   * Original separate total - sum of individual shipping charges.
   */
  const displayedSumPrice = comboTotals
    ? Math.max(
        0,
        Number(comboTotals.sumPrice || 0) -
          totalIndividualShipping
      )
    : 0;

  /**
   * You Save:
   * Adjusted separate purchase total - adjusted combo price.
   */
  const displayedSavings = comboTotals
    ? Math.max(
        0,
        displayedSumPrice - displayedComboPrice
      )
    : 0;

  /* ------------------------------------------------------------------------ */
  /* INDIVIDUAL COMBO PRODUCT DISPLAY                                         */
  /* ------------------------------------------------------------------------ */

  const getComboItemPrices = (item: any) => {
    const shippingCharge = getShippingCharge(item);

    // Retail / BA selling price after shipping deduction.
    const price = priceAfterShipping(
      item?.price,
      shippingCharge
    );

    // MRP after shipping deduction.
    const mrp = priceAfterShipping(
      item?.mrp,
      shippingCharge
    );

    return {
      price,
      mrp,
      shippingCharge,
    };
  };

  return (
    <motion.div
      key="combo"
      initial={{
        opacity: 0,
        y: 6,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
      exit={{
        opacity: 0,
        y: -6,
      }}
      className="pt-6"
    >
      {/* ------------------------------------------------------------------ */}
      {/* HEADER                                                               */}
      {/* ------------------------------------------------------------------ */}

      <div className="flex flex-wrap items-center gap-2">
        <Gift className="h-5 w-5 text-[#111]" />

        <h3 className="text-[16px] font-semibold text-[#111]">
          What's inside this combo
        </h3>

        <span className="rounded-full bg-[#F1F1F1] px-2.5 py-0.5 text-[10px] font-semibold text-[#555]">
          {comboItems.length} products
        </span>
      </div>

      <p className="mt-1 text-[11px] text-[#777]">
        Short details of every product included in {product.name}.
      </p>

      {/* ------------------------------------------------------------------ */}
      {/* COMBO SUMMARY BAR                                                    */}
      {/* ------------------------------------------------------------------ */}

      {comboTotals && (
        <div className="mt-4 grid gap-2.5 rounded-[10px] border border-[#E6E6E6] bg-[#FAFAFA] p-4 sm:grid-cols-3">

          {/* FINAL COMBO PRICE */}

          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#999]">
              Combo Price
            </p>

            <p
              className={`mt-1 text-[18px] font-bold ${
                showBAPricing
                  ? "text-[#126B40]"
                  : "text-[#111]"
              }`}
            >
              ₹{formatINR(displayedComboPrice)}
            </p>

            {comboShippingCharge > 0 && (
              <p className="mt-1 text-[10px] font-medium text-[#188447]">
                Shipping adjusted: -₹
                {formatINR(comboShippingCharge)}
              </p>
            )}
          </div>

          {/* FINAL SEPARATE PURCHASE PRICE */}

          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#999]">
              If Bought Separately
            </p>

            <p className="mt-1 text-[18px] font-medium text-[#89939B] line-through">
              ₹{formatINR(displayedSumPrice)}
            </p>

            {totalIndividualShipping > 0 && (
              <p className="mt-1 text-[10px] font-medium text-[#188447]">
                Shipping adjusted: -₹
                {formatINR(totalIndividualShipping)}
              </p>
            )}
          </div>

          {/* FINAL SAVINGS */}

          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#999]">
              You Save
            </p>

            <p className="mt-1 text-[18px] font-bold text-[#188447]">
              {displayedSavings > 0
                ? `₹${formatINR(displayedSavings)}`
                : "—"}
            </p>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* INDIVIDUAL COMBO PRODUCT CARDS                                      */}
      {/* ------------------------------------------------------------------ */}

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {comboItems.map((item: any, itemIndex: number) => {
          // Calculate each product's price independently.
          const {
            price: finalItemPrice,
            mrp: finalItemMrp,
            shippingCharge: itemShippingCharge,
          } = getComboItemPrices(item);

          const itemImages = Array.isArray(item.images)
            ? item.images
            : [];

          return (
            <article
              key={item.id}
              className="overflow-hidden rounded-[12px] border border-[#E6E6E6] bg-white transition hover:shadow-[0_8px_24px_rgba(0,0,0,0.07)]"
            >
              {/* MAIN IMAGE */}

              <div className="relative aspect-[4/3] bg-[#F3F3F3]">
                <button
                  type="button"
                  onClick={() => {
                    const idx = gallery.indexOf(
                      item.primaryImage
                    );

                    openFullscreen(idx >= 0 ? idx : 0);
                  }}
                  className="block h-full w-full"
                  aria-label={`View ${item.name} image`}
                >
                  <Image
                    src={item.primaryImage || PLACEHOLDER}
                    alt={item.name}
                    fill
                    sizes="(max-width: 768px) 100vw, 45vw"
                    className="object-cover"
                  />
                </button>

                <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-[#111] shadow-sm">
                  Item {itemIndex + 1} of {comboItems.length}
                </span>
              </div>

              {/* THUMBNAILS */}

              {itemImages.length > 1 && (
                <div className="flex gap-2 overflow-x-auto border-b border-[#EFEFEF] px-4 py-3">
                  {itemImages.map(
                    (img: string, imgIndex: number) => (
                      <button
                        key={`${item.id}-${img}-${imgIndex}`}
                        type="button"
                        onClick={() => {
                          const idx = gallery.indexOf(img);

                          openFullscreen(idx >= 0 ? idx : 0);
                        }}
                        className="relative h-[54px] w-[54px] flex-shrink-0 overflow-hidden rounded-[7px] border-2 border-[#E4E4E4] bg-white transition hover:border-[#111]"
                        aria-label={`${item.name} image ${imgIndex + 1}`}
                      >
                        <Image
                          src={img || PLACEHOLDER}
                          alt={`${item.name} ${imgIndex + 1}`}
                          fill
                          sizes="54px"
                          className="object-cover"
                        />
                      </button>
                    )
                  )}
                </div>
              )}

              {/* SHORT DETAILS */}

              <div className="p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.brand && (
                    <span className="rounded-full bg-[#F1F1F1] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#555]">
                      {item.brand}
                    </span>
                  )}

                  {item.taxName && (
                    <span className="rounded-full bg-[#F1F1F1] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#555]">
                      {item.taxName}
                    </span>
                  )}
                </div>

                <h4 className="mt-2 text-[15px] font-semibold leading-snug text-[#171717]">
                  {item.name}
                </h4>

                {/* PRODUCT INFORMATION */}

                <div className="mt-3 overflow-hidden rounded-[8px] border border-[#EFEFEF]">
                  {[
                    ["Category", item.category],
                    ["Sub Category", item.subcategory],
                    ["Brand", item.brand],
                    ["Product Code", item.productCode],
                  ]
                    .filter(([, value]) => Boolean(value))
                    .map(([label, value], rowIndex) => (
                      <div
                        key={label}
                        className={`flex justify-between gap-4 px-3 py-2 text-[10px] ${
                          rowIndex % 2 === 0
                            ? "bg-white"
                            : "bg-[#FCFCFC]"
                        }`}
                      >
                        <span className="text-[#888]">
                          {label}
                        </span>

                        <span className="text-right font-semibold text-[#2A2A2A]">
                          {value}
                        </span>
                      </div>
                    ))}
                </div>

                {/* -------------------------------------------------------- */}
                {/* PRICE — SHIPPING DEDUCTED                                 */}
                {/* -------------------------------------------------------- */}

                {showBAPricing ? (
                  <div className="mt-3 flex items-end justify-between gap-3 rounded-xl border border-[#E4E9E6] bg-gradient-to-br from-[#F6FBF8] to-white p-3">

                    {/* BA PRICE */}

                    <div>
                      <p className="text-[10px] font-semibold tracking-wide text-[#49745A]">
                        BA Price
                      </p>

                      <p className="mt-1 text-[20px] font-bold leading-none text-[#146C43]">
                        ₹{formatINR(finalItemPrice)}
                      </p>

                      {itemShippingCharge > 0 && (
                        <p className="mt-1 text-[9px] font-medium text-[#188447]">
                          Shipping: -₹
                          {formatINR(itemShippingCharge)}
                        </p>
                      )}
                    </div>

                    {/* MRP */}

                    {finalItemMrp > 0 && (
                      <div className="text-right">
                        <p className="text-[10px] font-medium uppercase tracking-wide text-[#78828A]">
                          MRP
                        </p>

                        <p className="mt-1 text-[14px] font-medium leading-none text-[#89939B] line-through">
                          ₹{formatINR(finalItemMrp)}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-3">
                    <div className="flex flex-wrap items-baseline gap-2">
                      {/* RETAIL PRICE */}

                      <span className="text-[18px] font-bold text-[#111]">
                        ₹{formatINR(finalItemPrice)}
                      </span>

                      {/* RETAIL MRP */}

                      {finalItemMrp > finalItemPrice && (
                        <span className="text-[12px] text-[#A7A7A7] line-through">
                          ₹{formatINR(finalItemMrp)}
                        </span>
                      )}
                    </div>

                    {itemShippingCharge > 0 && (
                      <p className="mt-1 text-[9px] font-medium text-[#188447]">
                        Shipping: -₹
                        {formatINR(itemShippingCharge)}
                      </p>
                    )}
                  </div>
                )}

                {/* COMMISSION — DISTRIBUTOR ONLY */}

                {showBAPricing &&
                  item.commission !== null &&
                  item.commission !== undefined && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                      <span className="text-[10px] font-semibold text-emerald-900">
                        Commission Value
                      </span>

                      <span className="whitespace-nowrap text-[12px] font-bold text-emerald-800">
                        {formatINR(item.commission)} pts

                        <span className="ml-1 text-[9px] font-medium">
                          /unit
                        </span>
                      </span>
                    </div>
                  )}

                {/* VIEW FULL PRODUCT */}

                <Link
                  href={buildProductPath(item.slug)}
                  className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-[#111] underline underline-offset-2 transition hover:text-[#666]"
                >
                  View full product

                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </motion.div>
  );
}
