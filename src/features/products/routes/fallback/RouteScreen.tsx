"use client";

import { useHydrated } from "@/lib/hooks/useHydrated";
import ProductDetail from "@/features/products/components/productDetail";
import Loader from "@/components/ui/Spinner/Loader";
import ErrorState from "@/components/common/ErrorState";

/**
 * ============================================================
 * Product Fallback Page
 * ============================================================
 *
 * Yeh page un sab product URLs ko handle karta hai
 * jinki HTML file static export mein nahi bani.
 *
 * How it works:
 *   1. User visits /product/<slug>/
 *   2. Apache: /product/<slug>/index.html exist nahi karta
 *   3. .htaccess rewrite: /product/fallback/index.html
 *   4. Yeh page URL se slug nikalta hai
 *   5. ProductDetail component API call karta hai
 *   6. Product render ho jata hai
 *
 * Result: Naya product aane pe rebuild nahi chahiye.
 */
export default function ProductFallbackPage() {
  const hydrated = useHydrated();
  let slug: string | null = null;
  let error: string | null = null;
  if (hydrated) {
    const parts = window.location.pathname.split("/").filter(Boolean);
    const productIdx = parts.indexOf("product");
    const extracted = productIdx >= 0 ? parts[productIdx + 1] : undefined;
    if (!extracted) error = "Invalid product URL";
    else if (extracted === "fallback") error = "No product slug in URL";
    else slug = extracted;
  }

  // Loading state
  if (!slug && !error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader width={200} height={200} />
      </div>
    );
  }

  // Error state
  if (error) {
    return <ErrorState kind="product" />;
  }

  return <ProductDetail productSlug={slug!} />;
}
