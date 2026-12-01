
"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { ChevronRight, X, ChevronLeft } from "lucide-react";

import { PLACEHOLDER } from "@/features/products/components/productDetail.parts/support";
import type { ProductDetailViewModel } from "./useProductDetail";

export default function ProductFullscreen({
  isFullscreen,
  gallery,
  closeFullscreen,
  fullscreenImageIndex,
  product,
  prevFullscreenImage,
  nextFullscreenImage,
  setFullscreenImageIndex,
}: Pick<
  ProductDetailViewModel,
  | "isFullscreen"
  | "gallery"
  | "closeFullscreen"
  | "fullscreenImageIndex"
  | "product"
  | "prevFullscreenImage"
  | "nextFullscreenImage"
  | "setFullscreenImageIndex"
>) {
  const [mounted, setMounted] = useState(false);

  // Wait until the component is mounted in the browser.
  useEffect(() => {
    setMounted(true);
  }, []);

  // Prevent background page scrolling while fullscreen is open.
  useEffect(() => {
    if (!isFullscreen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isFullscreen]);

  // Close fullscreen using Escape key.
  useEffect(() => {
    if (!isFullscreen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeFullscreen();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFullscreen, closeFullscreen]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {isFullscreen && gallery.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[2147483647] flex items-center justify-center bg-black/95"
          style={{ isolation: "isolate" }}
          onClick={closeFullscreen}
        >
          {/* Close Button */}
          <button
            type="button"
            onClick={closeFullscreen}
            className="absolute right-4 top-4 z-[2147483647] rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20"
            aria-label="Close fullscreen"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Image Counter */}
          <div className="absolute left-1/2 top-4 z-[2147483647] -translate-x-1/2 text-xs text-white/70">
            {fullscreenImageIndex + 1} / {gallery.length}
          </div>

          {/* Main Image */}
          <div
            className="relative z-[2147483647] h-[80vh] w-[90vw] max-w-5xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={gallery[fullscreenImageIndex] || product.image || PLACEHOLDER}
              alt={product.name}
              fill
              priority
              className="object-contain"
              sizes="90vw"
            />
          </div>

          {/* Previous / Next Buttons */}
          {gallery.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  prevFullscreenImage();
                }}
                className="absolute left-3 top-1/2 z-[2147483647] -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/25"
                aria-label="Previous image"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  nextFullscreenImage();
                }}
                className="absolute right-3 top-1/2 z-[2147483647] -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/25"
                aria-label="Next image"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}

          {/* Thumbnail Gallery */}
          <div
            className="absolute bottom-4 left-1/2 z-[2147483647] flex max-w-[85vw] -translate-x-1/2 gap-1.5 overflow-x-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {gallery.map((img, index) => (
              <button
                key={`${img}-${index}`}
                type="button"
                onClick={() => setFullscreenImageIndex(index)}
                className={`relative h-10 w-10 flex-shrink-0 overflow-hidden rounded border-2 transition ${
                  fullscreenImageIndex === index
                    ? "border-white opacity-100"
                    : "border-transparent opacity-50 hover:opacity-100"
                }`}
                aria-label={`Open image ${index + 1}`}
              >
                <Image
                  src={img || PLACEHOLDER}
                  alt=""
                  fill
                  sizes="40px"
                  className="object-cover"
                />
              </button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
