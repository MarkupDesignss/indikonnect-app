"use client";

import type { ContentResponse } from "@/lib/redux/api/Home/contentTypes";
import type { Ref } from "react";
import type { useRouter } from "next/navigation";
import m from "@/features/storefront/components/motion.module.css";
import { ripple } from "@/features/storefront/components/interactions";
import { getPromoPlaceholderImage } from "@/features/storefront/components/Home.parts/support";

/* Heading / description typography (same sizes as before) */
const descriptionClass = [
  "max-w-[530px] text-white",
  "[&_h1]:m-0 [&_h2]:m-0 [&_h3]:m-0 [&_p]:m-0",
  "[&_h1]:text-[15px] [&_h2]:text-[15px] [&_h3]:text-[15px] [&_p]:text-[15px]",
  "[&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_p]:font-semibold",
  "[&_h1]:leading-tight [&_h2]:leading-tight [&_h3]:leading-tight [&_p]:leading-tight",
  "sm:[&_h1]:text-[28px] sm:[&_h2]:text-[28px] sm:[&_h3]:text-[28px] sm:[&_p]:text-[28px]",
  "md:[&_h1]:text-[34px] md:[&_h2]:text-[34px] md:[&_h3]:text-[34px] md:[&_p]:text-[34px]",
  "lg:[&_h1]:text-[40px] lg:[&_h2]:text-[40px] lg:[&_h3]:text-[40px] lg:[&_p]:text-[40px]",
  "xl:[&_h1]:text-[46px] xl:[&_h2]:text-[46px] xl:[&_h3]:text-[46px] xl:[&_p]:text-[46px]",
].join(" ");

export function LifestyleBanner({
  apiResponse,
  router,
  parallaxRef,
}: {
  apiResponse?: ContentResponse | null;
  router: ReturnType<typeof useRouter>;
  parallaxRef: Ref<HTMLDivElement>;
}) {
  // Get banner data from API
  const content = apiResponse?.data?.find(
    (item) => item.slug === "home-page-second-banner",
  );

  const blocks = content?.blocks?.length ? content.blocks : [undefined];

  return (
    <section
      className="
        relative isolate
        w-full max-w-none
        overflow-hidden
        bg-white px-3
        sm:left-1/2 sm:w-screen sm:-translate-x-1/2
        sm:bg-[#11101f] sm:px-0
      "
    >
      {/*
        Mobile : rounded cards in one line, horizontal scroll + snap
        sm+    : full-width banner (only first block), same as before
      */}
      <div
        className="
          flex w-full snap-x snap-mandatory gap-3
          overflow-x-auto overscroll-x-contain scroll-smooth
          [-ms-overflow-style:none] [scrollbar-width:none]
          [&::-webkit-scrollbar]:hidden
          sm:block sm:gap-0 sm:overflow-visible sm:snap-none
        "
      >
        {blocks.map((block, index) => {
          const primaryImage = block?.images?.find((item) => item?.is_primary);

          const image =
            primaryImage?.url ||
            block?.images?.[0]?.url ||
            getPromoPlaceholderImage();

          return (
            <div
              key={block?.id ?? index}
              className={`
                relative shrink-0 snap-center overflow-hidden
                rounded-2xl bg-[#11101f] shadow-md
                aspect-[1920/650]
                ${blocks.length > 1 ? "w-[92%]" : "w-full"}
                sm:aspect-auto sm:h-[280px] sm:w-full sm:rounded-none sm:shadow-none
                md:h-[320px] lg:h-[360px] xl:h-[400px]
                ${index > 0 ? "sm:hidden" : ""}
              `}
            >
              {/* BACKGROUND IMAGE */}
              <div
                ref={index === 0 ? parallaxRef : undefined}
                className={`${index === 0 ? m.pxFrame : ""} absolute inset-0 h-full w-full [@media(max-width:639px)]:!transform-none`}
              >
                <img
                  src={image}
                  alt={
                    primaryImage?.alt_text ||
                    content?.title ||
                    "Premium Lifestyle"
                  }
                  className="block h-full w-full object-cover object-center"
                  onError={(e) => {
                    const fallback = getPromoPlaceholderImage();

                    if (e.currentTarget.src !== fallback) {
                      e.currentTarget.src = fallback;
                    }
                  }}
                />
              </div>

              {/* GRADIENT OVERLAY */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#11101f]/85 via-[#11101f]/45 to-transparent" />

              {/* BANNER CONTENT */}
              <div className="relative z-10 flex h-full items-center">
                <div className="w-full px-5 sm:px-8 md:px-12 lg:px-16 xl:px-24">
                  {/* SMALL HEADING */}
                  {block?.heading && (
                    <div
                      className="mb-1 max-w-[90%] text-[9px] font-medium tracking-wide text-white/85 sm:mb-3 sm:text-xs"
                      dangerouslySetInnerHTML={{ __html: block.heading }}
                    />
                  )}

                  {/* MAIN HEADING / DESCRIPTION */}
                  {block?.short_description && (
                    <div
                      className={descriptionClass}
                      dangerouslySetInnerHTML={{
                        __html: block.short_description,
                      }}
                    />
                  )}

                  {/* EXPLORE BUTTON */}
                  <button
                    type="button"
                    onClick={(e) => {
                      ripple(e);
                      router.push("/products");
                    }}
                    className="
                      group mt-2 inline-flex h-[28px] items-center gap-1.5
                      rounded-lg bg-white px-3
                      text-[10px] font-semibold text-[#171717]
                      shadow-md transition-all duration-300
                      hover:-translate-y-0.5 hover:bg-[#f2f2f2]
                      sm:mt-5 sm:h-[42px] sm:px-5 sm:text-xs
                    "
                  >
                    Explore All Products
                    <span className="text-sm transition-transform duration-300 group-hover:translate-x-1">
                      →
                    </span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
