"use client";

import { useHydrated } from "@/lib/hooks/useHydrated";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type TouchEvent,
  type WheelEvent,
} from "react";
import { createPortal } from "react-dom";

import {
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

import { AnimatePresence, motion } from "framer-motion";

import { useGetTestimonialsQuery } from "@/lib/redux/api/testimonialApi";

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

const TESTIMONIAL_SYNC_EVENT = "indiekonnect:testimonial-sync";

type TestimonialSyncSource = "video" | "text";

function notifyTestimonialChange(
  id: number,
  source: TestimonialSyncSource
) {
  if (typeof window === "undefined") return;

  window.dispatchEvent(
    new CustomEvent(TESTIMONIAL_SYNC_EVENT, {
      detail: { id, source },
    })
  );
}

interface Testimonial {
  id: number;
  video_path: string;
  video_title: string;
  person_name: string;
  heading: string;
  rating: string;
  text: string;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
  view_counts?: number | string;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function normalizeAssetUrl(value?: string | null): string {
  if (!value) return "";

  const url = String(value).trim();

  if (!url) return "";

  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("blob:") ||
    url.startsWith("data:")
  ) {
    return url;
  }

  const cleanPath = url.replace(/^\/+/, "");

  if (cleanPath.startsWith("storage/")) {
    return cleanPath;
  }

  if (
    cleanPath.startsWith("reels/") ||
    cleanPath.startsWith("uploads/") ||
    cleanPath.startsWith("products/") ||
    cleanPath.startsWith("testimonials/")
  ) {
    return `https://indiekonnect.com/backend/storage/${cleanPath}`;
  }

  return url;
}

function getTestimonialVideo(t: Testimonial): string {
  return normalizeAssetUrl(t?.video_path || "");
}

function safelyPlayVideo(
  video: HTMLVideoElement | null,
  muted: boolean
) {
  if (!video) return;

  try {
    video.muted = muted;
    video.playsInline = true;

    const promise = video.play();

    if (promise !== undefined) {
      promise.catch(() => {});
    }
  } catch {}
}

/* ------------------------------------------------------------------ */
/* Carousel Video Card                                                */
/* ------------------------------------------------------------------ */

function CarouselVideoCard({
  item,
  isCenter,
}: {
  item: Testimonial;
  isCenter: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoUrl = getTestimonialVideo(item);

  useEffect(() => {
    const video = videoRef.current;

    if (!video || !videoUrl) return;

    let cancelled = false;

    try {
      video.load();
    } catch {}

    const tryPlay = () => {
      if (cancelled) return;

      safelyPlayVideo(video, true);
    };

    const timeout1 = window.setTimeout(tryPlay, 300);
    const timeout2 = window.setTimeout(tryPlay, 1200);

    video.addEventListener("loadeddata", tryPlay);
    video.addEventListener("canplay", tryPlay);
    video.addEventListener("canplaythrough", tryPlay);

    return () => {
      cancelled = true;

      window.clearTimeout(timeout1);
      window.clearTimeout(timeout2);

      video.removeEventListener("loadeddata", tryPlay);
      video.removeEventListener("canplay", tryPlay);
      video.removeEventListener("canplaythrough", tryPlay);

      try {
        video.pause();
      } catch {}
    };
  }, [videoUrl]);

  if (!videoUrl) {
    return (
      <div className="absolute inset-0 bg-gradient-to-br from-gray-700 to-gray-900" />
    );
  }

  return (
    <video
      ref={videoRef}
      src={videoUrl}
      className="absolute inset-0 h-full w-full object-cover"
      playsInline
      muted
      loop
      preload={isCenter ? "auto" : "metadata"}
      {...{ "webkit-playsinline": "true" }}
      onLoadedData={(e) => safelyPlayVideo(e.currentTarget, true)}
      onCanPlay={(e) => safelyPlayVideo(e.currentTarget, true)}
      style={{
        willChange: isCenter ? "auto" : "transform",
        backgroundColor: "#1a1a1a",
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Mobile Card                                                        */
/* ------------------------------------------------------------------ */

function MobileTestimonialCard({
  item,
  onOpen,
}: {
  item: Testimonial;
  onOpen: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoUrl = getTestimonialVideo(item);

  useEffect(() => {
    const video = videoRef.current;

    if (!video) return;

    try {
      video.load();
    } catch {}

    safelyPlayVideo(video, true);

    return () => {
      try {
        video.pause();
      } catch {}
    };
  }, [videoUrl]);

  return (
    <div
      onClick={onOpen}
      className="relative h-[440px] w-full cursor-pointer overflow-hidden rounded-[16px] bg-[#dcdcdc] shadow-[0_10px_30px_rgba(0,0,0,0.18)] sm:h-[460px]"
    >
      {videoUrl ? (
        <video
          ref={videoRef}
          src={videoUrl}
          muted
          loop
          autoPlay
          playsInline
          preload="auto"
          className="absolute inset-0 h-full w-full object-cover"
          onLoadedData={(e) => safelyPlayVideo(e.currentTarget, true)}
          onCanPlay={(e) => safelyPlayVideo(e.currentTarget, true)}
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-gray-700 to-gray-900" />
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/45" />

      <div className="absolute bottom-3 left-3 right-3 z-20">
        <h3 className="truncate text-[15px] font-semibold leading-tight text-white">
          {item.person_name}
        </h3>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Side Preview (Modal)                                               */
/* ------------------------------------------------------------------ */

function TestimonialSidePreview({
  testimonial,
  side,
}: {
  testimonial: Testimonial;
  side: "left" | "right";
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoUrl = getTestimonialVideo(testimonial);

  useEffect(() => {
    const video = videoRef.current;

    if (!video) return;

    video.muted = true;
    video.loop = true;
    video.playsInline = true;

    try {
      video.load();
    } catch {}

    safelyPlayVideo(video, true);

    const handle = () => safelyPlayVideo(video, true);

    video.addEventListener("loadeddata", handle);
    video.addEventListener("canplay", handle);

    const timeout = window.setTimeout(handle, 500);

    return () => {
      window.clearTimeout(timeout);

      video.removeEventListener("loadeddata", handle);
      video.removeEventListener("canplay", handle);

      try {
        video.pause();
      } catch {}
    };
  }, [videoUrl]);

  return (
    <motion.div
      initial={{
        opacity: 0,
        x: side === "left" ? -60 : 60,
        scale: 0.88,
      }}
      animate={{ opacity: 0.38, x: 0, scale: 0.82 }}
      exit={{
        opacity: 0,
        x: side === "left" ? -60 : 60,
        scale: 0.88,
      }}
      transition={{
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={`pointer-events-none absolute top-1/2 z-[20] hidden h-[68vh] w-[240px] -translate-y-1/2 overflow-hidden rounded-[15px] bg-black shadow-[0_25px_70px_rgba(0,0,0,0.38)] lg:block ${
        side === "left"
          ? "right-[calc(50%+180px)]"
          : "left-[calc(50%+180px)]"
      }`}
    >
      {videoUrl ? (
        <video
          ref={videoRef}
          src={videoUrl}
          muted
          autoPlay
          loop
          playsInline
          preload="auto"
          className="absolute inset-0 h-full w-full object-cover"
          onLoadedData={() =>
            safelyPlayVideo(videoRef.current, true)
          }
          onCanPlay={() =>
            safelyPlayVideo(videoRef.current, true)
          }
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-gray-800 to-gray-900" />
      )}

      <div className="absolute inset-0 bg-black/48" />
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Main                                                               */
/* ------------------------------------------------------------------ */

export default function CustomerTestimonials() {
  const { data, isLoading, isError } = useGetTestimonialsQuery();

  const testimonials: Testimonial[] = useMemo(() => {
    return (data?.data?.data ?? [])
      .filter((item: Testimonial) => item.is_active)
      .sort(
        (a: Testimonial, b: Testimonial) =>
          a.display_order - b.display_order
      );
  }, [data]);

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isMuted, setIsMuted] = useState(true);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const transitionTimer = useRef<number | null>(null);

  const clearTransitionTimer = useCallback(() => {
    if (transitionTimer.current !== null) {
      window.clearTimeout(transitionTimer.current);
      transitionTimer.current = null;
    }
  }, []);

  useEffect(() => clearTransitionTimer, [clearTransitionTimer]);

  const mounted = useHydrated();

  // Single active index shared by mobile + desktop
  const [activeIndex, setActiveIndex] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  /* Desktop manual drag / horizontal scroll refs */
  const desktopDragStartX = useRef<number | null>(null);
  const suppressCardClick = useRef(false);
  const wheelLock = useRef<number | null>(null);

  /* Mobile swipe refs */
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const lastIndex = Math.max(0, testimonials.length - 1);

  useEffect(() => {
    if (activeIndex > lastIndex) {
      setActiveIndex(lastIndex);
    }
  }, [activeIndex, lastIndex]);

  const getRelativeOffset = useCallback(
    (index: number, currentIndex: number) => {
      if (testimonials.length === 0) return 0;

      let offset = index - currentIndex;

      const half = Math.floor(testimonials.length / 2);

      if (offset > half) {
        offset -= testimonials.length;
      }

      if (offset < -half) {
        offset += testimonials.length;
      }

      return offset;
    },
    [testimonials.length]
  );

  /* ---------------------------------------------------------------- */
  /* Manual Next / Previous                                           */
  /* ---------------------------------------------------------------- */

  const nextSlide = useCallback(() => {
    if (testimonials.length <= 1) return;

    const nextIndex = (activeIndex + 1) % testimonials.length;

    setActiveIndex(nextIndex);

    notifyTestimonialChange(testimonials[nextIndex].id, "video");
  }, [activeIndex, testimonials]);

  const previousSlide = useCallback(() => {
    if (testimonials.length <= 1) return;

    const previousIndex =
      (activeIndex - 1 + testimonials.length) % testimonials.length;

    setActiveIndex(previousIndex);

    notifyTestimonialChange(testimonials[previousIndex].id, "video");
  }, [activeIndex, testimonials]);

  /* ---------------------------------------------------------------- */
  /* Mobile Swipe (one-by-one, no horizontal scroll)                  */
  /* ---------------------------------------------------------------- */

  const handleMobileTouchStart = useCallback(
    (event: TouchEvent<HTMLDivElement>) => {
      const touch = event.touches[0];

      touchStartX.current = touch.clientX;
      touchStartY.current = touch.clientY;
    },
    []
  );

  const handleMobileTouchEnd = useCallback(
    (event: TouchEvent<HTMLDivElement>) => {
      if (touchStartX.current === null || touchStartY.current === null) {
        return;
      }

      const touch = event.changedTouches[0];

      const diffX = touchStartX.current - touch.clientX;
      const diffY = touchStartY.current - touch.clientY;

      touchStartX.current = null;
      touchStartY.current = null;

      // Only react to clear horizontal swipes
      if (Math.abs(diffX) < 50 || Math.abs(diffX) < Math.abs(diffY)) {
        return;
      }

      if (diffX > 0) {
        nextSlide();
      } else {
        previousSlide();
      }
    },
    [nextSlide, previousSlide]
  );

  /* ---------------------------------------------------------------- */
  /* Desktop Mouse / Touch Drag                                       */
  /* ---------------------------------------------------------------- */

  const handleDesktopPointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (event.pointerType === "mouse" && event.button !== 0) {
        return;
      }

      const target = event.target as HTMLElement;

      // Arrow buttons should work normally, without starting a drag.
      if (target.closest("button")) {
        return;
      }

      desktopDragStartX.current = event.clientX;

      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {}
    },
    []
  );

  const handleDesktopPointerUp = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (desktopDragStartX.current === null) return;

      const startX = desktopDragStartX.current;
      const difference = startX - event.clientX;

      desktopDragStartX.current = null;

      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {}

      // Ignore small movements so normal card clicks still work.
      if (Math.abs(difference) < 50) return;

      event.preventDefault();

      // Prevent opening a card after the user has dragged the carousel.
      suppressCardClick.current = true;

      window.setTimeout(() => {
        suppressCardClick.current = false;
      }, 150);

      if (difference > 0) {
        nextSlide();
      } else {
        previousSlide();
      }
    },
    [nextSlide, previousSlide]
  );

  const handleDesktopPointerCancel = useCallback(() => {
    desktopDragStartX.current = null;
  }, []);

  /* ---------------------------------------------------------------- */
  /* Desktop Trackpad Horizontal Scroll                               */
  /* ---------------------------------------------------------------- */

  const handleDesktopWheel = useCallback(
    (event: WheelEvent<HTMLDivElement>) => {
      const isHorizontalScroll =
        Math.abs(event.deltaX) > Math.abs(event.deltaY);

      if (!isHorizontalScroll || Math.abs(event.deltaX) < 20) {
        return;
      }

      event.preventDefault();

      // Avoid changing multiple slides from one trackpad gesture.
      if (wheelLock.current !== null) return;

      if (event.deltaX > 0) {
        nextSlide();
      } else {
        previousSlide();
      }

      wheelLock.current = window.setTimeout(() => {
        wheelLock.current = null;
      }, 550);
    },
    [nextSlide, previousSlide]
  );

  useEffect(() => {
    return () => {
      if (wheelLock.current !== null) {
        window.clearTimeout(wheelLock.current);
      }
    };
  }, []);

  /* ---------------------------------------------------------------- */
  /* Visible Cards                                                    */
  /* ---------------------------------------------------------------- */

  const visibleCards = useMemo(() => {
    return testimonials.map((item, index) => ({
      ...item,
      offset: getRelativeOffset(index, activeIndex),
    }));
  }, [testimonials, activeIndex, getRelativeOffset]);

  /* ---------------------------------------------------------------- */
  /* Sync With Text Carousel                                          */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    const handleTextChange = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          id: number;
          source: TestimonialSyncSource;
        }>
      ).detail;

      if (!detail || detail.source !== "text") return;

      const targetIndex = testimonials.findIndex(
        (item) => item.id === detail.id
      );

      if (targetIndex < 0) return;

      setActiveIndex(targetIndex);
    };

    window.addEventListener(TESTIMONIAL_SYNC_EVENT, handleTextChange);

    return () => {
      window.removeEventListener(
        TESTIMONIAL_SYNC_EVENT,
        handleTextChange
      );
    };
  }, [testimonials]);

  /* ---------------------------------------------------------------- */
  /* Open Modal                                                       */
  /* ---------------------------------------------------------------- */

  const openModal = useCallback(
    (index: number) => {
      setSelectedIndex(index);
      setActiveIndex(index);

      if (testimonials[index]) {
        notifyTestimonialChange(testimonials[index].id, "video");
      }

      setDirection(1);
      setIsMuted(true);
      setIsTransitioning(false);
    },
    [testimonials]
  );

  /* ---------------------------------------------------------------- */
  /* Close Modal                                                      */
  /* ---------------------------------------------------------------- */

  const closeModal = useCallback(() => {
    clearTransitionTimer();

    setSelectedIndex(null);
    setIsTransitioning(false);

    if (videoRef.current) {
      videoRef.current.pause();
    }

    if (
      typeof document !== "undefined" &&
      document.fullscreenElement
    ) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, [clearTransitionTimer]);

  /* ---------------------------------------------------------------- */
  /* Modal Next / Previous                                            */
  /* ---------------------------------------------------------------- */

  const handleNext = useCallback(
    (event?: MouseEvent | PointerEvent) => {
      event?.preventDefault();
      event?.stopPropagation();

      if (
        !testimonials.length ||
        selectedIndex === null ||
        isTransitioning
      ) {
        return;
      }

      const nextIndex = (selectedIndex + 1) % testimonials.length;

      setDirection(1);
      setIsTransitioning(true);

      setSelectedIndex(nextIndex);
      setActiveIndex(nextIndex);

      notifyTestimonialChange(testimonials[nextIndex].id, "video");

      clearTransitionTimer();

      transitionTimer.current = window.setTimeout(() => {
        transitionTimer.current = null;
        setIsTransitioning(false);
      }, 400);
    },
    [testimonials, selectedIndex, isTransitioning, clearTransitionTimer]
  );

  const handlePrevious = useCallback(
    (event?: MouseEvent | PointerEvent) => {
      event?.preventDefault();
      event?.stopPropagation();

      if (
        !testimonials.length ||
        selectedIndex === null ||
        isTransitioning
      ) {
        return;
      }

      const previousIndex =
        (selectedIndex - 1 + testimonials.length) % testimonials.length;

      setDirection(-1);
      setIsTransitioning(true);

      setSelectedIndex(previousIndex);
      setActiveIndex(previousIndex);

      notifyTestimonialChange(testimonials[previousIndex].id, "video");

      clearTransitionTimer();

      transitionTimer.current = window.setTimeout(() => {
        transitionTimer.current = null;
        setIsTransitioning(false);
      }, 400);
    },
    [testimonials, selectedIndex, isTransitioning, clearTransitionTimer]
  );

  /* ---------------------------------------------------------------- */
  /* Video Controls                                                   */
  /* ---------------------------------------------------------------- */

  const togglePlay = useCallback((event: MouseEvent) => {
    event.stopPropagation();

    const video = videoRef.current;

    if (!video) return;

    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, []);

  const toggleMute = useCallback(
    (event: MouseEvent) => {
      event.stopPropagation();

      const video = videoRef.current;

      if (!video) return;

      const nextMuted = !isMuted;

      video.muted = nextMuted;

      setIsMuted(nextMuted);

      if (!nextMuted && video.paused) {
        video.play().catch(() => {});
      }
    },
    [isMuted]
  );

  /* ---------------------------------------------------------------- */
  /* Body Scroll Lock                                                 */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (selectedIndex === null) {
      document.body.style.overflow = "";
      return;
    }

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedIndex]);

  /* ---------------------------------------------------------------- */
  /* Keyboard Controls                                                */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (selectedIndex === null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal();
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNext();
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        handlePrevious();
        return;
      }

      if (event.key === " ") {
        event.preventDefault();

        const video = videoRef.current;

        if (!video) return;

        if (video.paused) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedIndex, closeModal, handleNext, handlePrevious]);

  /* ---------------------------------------------------------------- */
  /* Modal Video Autoplay                                             */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (selectedIndex === null || !testimonials[selectedIndex]) {
      return;
    }

    const timer = window.setTimeout(() => {
      const video = videoRef.current;

      if (!video) return;

      try {
        video.currentTime = 0;
      } catch {}

      video.muted = isMuted;

      safelyPlayVideo(video, isMuted);

      video.play().catch(() => {});
    }, 180);

    return () => window.clearTimeout(timer);
  }, [selectedIndex, testimonials, isMuted]);

  /* ---------------------------------------------------------------- */
  /* Loading / Error / Empty                                          */
  /* ---------------------------------------------------------------- */

  if (isLoading) {
    return (
      <section className="relative w-full overflow-hidden bg-white py-14">
        <div className="flex min-h-[420px] items-center justify-center">
          <p className="text-sm text-[#777777]">Loading testimonials...</p>
        </div>
      </section>
    );
  }

  if (isError) {
    return (
      <section className="relative w-full overflow-hidden bg-white py-14">
        <div className="flex min-h-[420px] items-center justify-center">
          <p className="text-sm text-red-500">
            Failed to load testimonials.
          </p>
        </div>
      </section>
    );
  }

  if (testimonials.length === 0) {
    return (
      <section className="relative w-full overflow-hidden bg-white py-14">
        <div className="relative z-30 mb-7 px-4 text-center">
          <span className="mb-3 block text-[11px] font-semibold uppercase tracking-[0.35em] text-[#0F1A3C]/50">
            Discover
          </span>

          <h2 className="font-serif text-[28px] font-medium leading-[1.05] tracking-[-0.035em] text-[#111111] sm:text-[34px] lg:text-[40px]">
            Customer Testimonials And Stories
          </h2>

          <p className="mx-auto mt-3 max-w-[520px] text-[11px] leading-5 text-[#777777] sm:text-[13px] sm:leading-6">
            No testimonials available right now.
          </p>
        </div>
      </section>
    );
  }

  /* ---------------------------------------------------------------- */
  /* Modal Data                                                       */
  /* ---------------------------------------------------------------- */

  const selectedTestimonial =
    selectedIndex !== null ? testimonials[selectedIndex] ?? null : null;

  const previousIndex =
    selectedIndex === null
      ? 0
      : (selectedIndex - 1 + testimonials.length) % testimonials.length;

  const nextIndex =
    selectedIndex === null
      ? 0
      : (selectedIndex + 1) % testimonials.length;

  const previousTestimonial = testimonials[previousIndex] || null;

  const nextTestimonial = testimonials[nextIndex] || null;

  const mobileTestimonial = testimonials[activeIndex] ?? testimonials[0];

  /* ---------------------------------------------------------------- */
  /* Modal Portal                                                     */
  /* ---------------------------------------------------------------- */

  const modalContent =
    mounted && selectedTestimonial && selectedIndex !== null
      ? createPortal(
          <div
            className="fixed inset-0 z-[2147483647] flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-black/80"
            style={{
              isolation: "isolate",
              zIndex: 2147483647,
            }}
            onClick={closeModal}
          >
            <div
              className="pointer-events-none absolute inset-0 scale-110 bg-cover bg-center blur-[25px]"
              style={{
                backgroundImage: `url("${getTestimonialVideo(
                  selectedTestimonial
                )}")`,
              }}
            />

            <div className="pointer-events-none absolute inset-0 bg-black/65 backdrop-blur-[9px]" />

            <div
              className="absolute right-4 top-3 z-[2147483647] flex flex-col items-center gap-2"
              style={{ zIndex: 2147483647 }}
            >
              <button
                type="button"
                aria-label="Close"
                onClick={(event) => {
                  event.stopPropagation();
                  closeModal();
                }}
                className="flex h-10 w-10 items-center justify-center text-white transition duration-200 hover:scale-110"
              >
                <X size={32} strokeWidth={2} />
              </button>
            </div>

            <motion.div
              className="relative flex h-full w-full items-center justify-center"
              style={{ zIndex: 2147483646 }}
              onClick={(e) => e.stopPropagation()}
            >
              <AnimatePresence>
                {testimonials.length > 1 && previousTestimonial && (
                  <TestimonialSidePreview
                    key={`left-${previousTestimonial.id}`}
                    testimonial={previousTestimonial}
                    side="left"
                  />
                )}
              </AnimatePresence>

              <AnimatePresence>
                {testimonials.length > 1 && nextTestimonial && (
                  <TestimonialSidePreview
                    key={`right-${nextTestimonial.id}`}
                    testimonial={nextTestimonial}
                    side="right"
                  />
                )}
              </AnimatePresence>

              <AnimatePresence initial={false} mode="wait">
                <motion.div
                  key={String(selectedTestimonial.id)}
                  ref={stageRef}
                  initial={{
                    opacity: 0,
                    scale: 0.96,
                    x: direction === 1 ? 35 : -35,
                  }}
                  animate={{
                    opacity: 1,
                    scale: 1,
                    x: 0,
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.96,
                    x: direction === 1 ? -35 : 35,
                  }}
                  transition={{
                    duration: 0.32,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="relative z-[200] h-[88vh] max-h-[820px] w-[400px] max-w-full overflow-hidden bg-black shadow-[0_30px_100px_rgba(0,0,0,0.65)] md:rounded-[5px]"
                  onClick={(e) => e.stopPropagation()}
                >
                  {getTestimonialVideo(selectedTestimonial) ? (
                    <video
                      ref={videoRef}
                      key={getTestimonialVideo(selectedTestimonial)}
                      src={getTestimonialVideo(selectedTestimonial)}
                      autoPlay
                      loop
                      playsInline
                      muted={isMuted}
                      preload="auto"
                      onClick={togglePlay}
                      onLoadedData={(e) =>
                        safelyPlayVideo(e.currentTarget, isMuted)
                      }
                      onCanPlay={(e) =>
                        safelyPlayVideo(e.currentTarget, isMuted)
                      }
                      className="absolute inset-0 h-full w-full cursor-pointer bg-black object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-gray-800 to-gray-900">
                      <p className="text-sm text-white/60">
                        No video available
                      </p>
                    </div>
                  )}

                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[16%] bg-gradient-to-b from-black/30 to-transparent" />

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[23%] bg-gradient-to-t from-black/60 via-black/10 to-transparent" />

                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? "Unmute" : "Mute"}
                    className="absolute right-4 top-5 z-[500] flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition hover:bg-white hover:text-black"
                  >
                    {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
                  </button>

                  <div className="absolute bottom-8 left-6 right-6 z-[600]">
                    <h3 className="text-[20px] font-semibold leading-tight text-white drop-shadow-lg sm:text-[24px]">
                      {selectedTestimonial.person_name}
                    </h3>

                    {selectedTestimonial.heading && (
                      <p className="mt-1 text-[13px] text-white/70 drop-shadow">
                        {selectedTestimonial.heading}
                      </p>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>

              {testimonials.length > 1 && (
                <button
                  type="button"
                  aria-label="Previous testimonial"
                  onClick={handlePrevious}
                  className="absolute left-[calc(50%-240px)] top-1/2 z-[2147483647] hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-black shadow-[0_8px_25px_rgba(0,0,0,0.28)] transition-all duration-200 hover:scale-110 hover:bg-black hover:text-white lg:flex xl:left-[calc(50%-245px)]"
                  style={{ zIndex: 2147483647 }}
                >
                  <ChevronLeft size={23} strokeWidth={2.5} />
                </button>
              )}

              {testimonials.length > 1 && (
                <button
                  type="button"
                  aria-label="Next testimonial"
                  onClick={handleNext}
                  className="absolute right-[calc(50%-240px)] top-1/2 z-[2147483647] hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-black shadow-[0_8px_25px_rgba(0,0,0,0.28)] transition-all duration-200 hover:scale-110 hover:bg-black hover:text-white lg:flex xl:right-[calc(50%-245px)]"
                  style={{ zIndex: 2147483647 }}
                >
                  <ChevronRight size={23} strokeWidth={2.5} />
                </button>
              )}

              {testimonials.length > 1 && (
                <button
                  type="button"
                  aria-label="Previous testimonial"
                  onClick={handlePrevious}
                  className="absolute left-2 top-1/2 z-[2147483647] flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md md:hidden"
                  style={{ zIndex: 2147483647 }}
                >
                  <ChevronLeft size={25} />
                </button>
              )}

              {testimonials.length > 1 && (
                <button
                  type="button"
                  aria-label="Next testimonial"
                  onClick={handleNext}
                  className="absolute right-2 top-1/2 z-[2147483647] flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md md:hidden"
                  style={{ zIndex: 2147483647 }}
                >
                  <ChevronRight size={25} />
                </button>
              )}
            </motion.div>
          </div>,
          document.body
        )
      : null;

  /* ---------------------------------------------------------------- */
  /* Render                                                           */
  /* ---------------------------------------------------------------- */

  return (
    <>
      <section className="relative w-full overflow-hidden bg-white py-8 sm:py-10 md:py-12 lg:py-14">
        <div className="relative z-30 mb-7 px-4 text-center sm:mb-8 md:mb-9">
          <span className="mb-3 block text-[11px] font-semibold uppercase tracking-[0.35em] text-[#0F1A3C]/50">
            Discover
          </span>

          <h2 className="font-serif text-[28px] font-medium leading-[1.05] tracking-[-0.035em] text-[#111111] sm:text-[34px] lg:text-[40px]">
            Customer Testimonials And Stories
          </h2>

          <p className="mx-auto mt-2 max-w-[520px] text-[11px] leading-5 text-[#777777] sm:text-[13px] sm:leading-6">
            Real stories from our happy customers.
          </p>

          <div className="mx-auto mt-5 h-px w-16 bg-[#0F1A3C]/20" />
        </div>

        {/* ---------------------------------------------------------- */}
        {/* MOBILE: ONE CARD AT A TIME (no scroll, no dots)            */}
        {/* ---------------------------------------------------------- */}

        <div className="relative w-full px-4 md:hidden">
          <div
            className="relative mx-auto w-full max-w-[420px] touch-pan-y"
            onTouchStart={handleMobileTouchStart}
            onTouchEnd={handleMobileTouchEnd}
          >
            <MobileTestimonialCard
              key={mobileTestimonial.id}
              item={mobileTestimonial}
              onOpen={() => openModal(activeIndex)}
            />

            {testimonials.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous testimonial"
                  onClick={(event) => {
                    event.stopPropagation();
                    previousSlide();
                  }}
                  className="absolute left-2 top-1/2 z-30 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-black shadow-md backdrop-blur-sm active:scale-95"
                >
                  <ChevronLeft size={22} strokeWidth={2.2} />
                </button>

                <button
                  type="button"
                  aria-label="Next testimonial"
                  onClick={(event) => {
                    event.stopPropagation();
                    nextSlide();
                  }}
                  className="absolute right-2 top-1/2 z-30 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-black shadow-md backdrop-blur-sm active:scale-95"
                >
                  <ChevronRight size={22} strokeWidth={2.2} />
                </button>
              </>
            )}
          </div>

          {testimonials.length > 1 && (
            <p className="mt-4 text-center text-[12px] font-medium tracking-wide text-[#0F1A3C]/60">
              {activeIndex + 1} / {testimonials.length}
            </p>
          )}
        </div>

        {/* ---------------------------------------------------------- */}
        {/* DESKTOP MANUAL ARC CAROUSEL                                */}
        {/* ---------------------------------------------------------- */}

        <div className="relative mx-auto hidden h-[420px] w-full select-none items-center justify-center md:flex">
          {testimonials.length > 1 && (
            <button
              type="button"
              onClick={previousSlide}
              aria-label="Previous testimonial"
              className="absolute left-0 top-1/2 z-[80] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.18)] transition-all duration-200 hover:scale-105 hover:bg-[#f7f7f7] sm:h-10 sm:w-10"
            >
              <ChevronLeft
                size={25}
                strokeWidth={1.8}
                className="text-[#686868]"
              />
            </button>
          )}

          {testimonials.length > 1 && (
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next testimonial"
              className="absolute right-0 top-1/2 z-[80] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#242424] bg-white shadow-sm transition-all duration-200 hover:scale-105 hover:bg-[#f7f7f7] sm:h-10 sm:w-10"
            >
              <ChevronRight
                size={25}
                strokeWidth={1.8}
                className="text-[#686868]"
              />
            </button>
          )}

          <div
            className="relative h-full w-full max-w-[1280px] cursor-grab touch-pan-y active:cursor-grabbing"
            style={{
              perspective: "1400px",
              userSelect: "none",
            }}
            onPointerDown={handleDesktopPointerDown}
            onPointerUp={handleDesktopPointerUp}
            onPointerCancel={handleDesktopPointerCancel}
            onWheel={handleDesktopWheel}
          >
            {visibleCards.map((item) => {
              const { offset } = item;

              if (Math.abs(offset) > 3) return null;

              const isCenter = offset === 0;

              const CARD_WIDTH = 220;

              const cardConfig = {
                "-3": {
                  x: -360,
                  y: 82,
                  scale: 0.72,
                  rotate: -10,
                  opacity: 0.85,
                  z: 10,
                  width: CARD_WIDTH,
                  height: 320,
                },
                "-2": {
                  x: -255,
                  y: 50,
                  scale: 0.8,
                  rotate: -7,
                  opacity: 0.95,
                  z: 20,
                  width: CARD_WIDTH,
                  height: 355,
                },
                "-1": {
                  x: -140,
                  y: 22,
                  scale: 0.9,
                  rotate: -4,
                  opacity: 1,
                  z: 30,
                  width: CARD_WIDTH,
                  height: 390,
                },
                "0": {
                  x: 0,
                  y: 0,
                  scale: 1,
                  rotate: 0,
                  opacity: 1,
                  z: 60,
                  width: CARD_WIDTH,
                  height: 430,
                },
                "1": {
                  x: 140,
                  y: 22,
                  scale: 0.9,
                  rotate: 4,
                  opacity: 1,
                  z: 30,
                  width: CARD_WIDTH,
                  height: 390,
                },
                "2": {
                  x: 255,
                  y: 50,
                  scale: 0.8,
                  rotate: 7,
                  opacity: 0.95,
                  z: 20,
                  width: CARD_WIDTH,
                  height: 355,
                },
                "3": {
                  x: 360,
                  y: 82,
                  scale: 0.72,
                  rotate: 10,
                  opacity: 0.85,
                  z: 10,
                  width: CARD_WIDTH,
                  height: 320,
                },
              } as const;

              const config =
                cardConfig[offset.toString() as keyof typeof cardConfig];

              if (!config) return null;

              return (
                <div
                  key={item.id}
                  className="absolute left-1/2 top-1/2 cursor-pointer"
                  onClick={() => {
                    if (suppressCardClick.current) {
                      suppressCardClick.current = false;
                      return;
                    }

                    const targetIndex = testimonials.findIndex(
                      (testimonial) => testimonial.id === item.id
                    );

                    if (targetIndex !== -1) {
                      openModal(targetIndex);
                    }
                  }}
                  style={{
                    width: `${config.width}px`,
                    height: `${config.height}px`,
                    zIndex: config.z,
                    opacity: config.opacity,
                    transform: `
                      translate(
                        calc(-50% + ${config.x}px),
                        calc(-50% + ${config.y}px)
                      )
                      scale(${config.scale})
                      rotate(${config.rotate}deg)
                    `,
                    transition:
                      "transform 650ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms ease",
                  }}
                >
                  <div
                    className={[
                      "relative h-full w-full overflow-hidden rounded-[14px] bg-[#dcdcdc]",
                      "shadow-[0_9px_28px_rgba(0,0,0,0.22)]",
                      isCenter ? "ring-1 ring-black/5" : "",
                    ].join(" ")}
                  >
                    <CarouselVideoCard item={item} isCenter={isCenter} />

                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/40" />

                    <div className="absolute bottom-3 left-3 right-3 z-20">
                      <h3 className="truncate text-[14px] font-semibold leading-tight text-white sm:text-[16px]">
                        {item.person_name}
                      </h3>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {modalContent}
    </>
  );
}