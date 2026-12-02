"use client";

import Image from "next/image";
import { useMemo, useRef } from "react";

import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";

import { Eyebrow, Section } from "@/features/landing/components/design-system/index";
import { scrub } from "@/features/landing/components/design-system/motion";
import styles from "@/features/landing/components/components/sections/Nation.module.css";

import { useGetLandingPageQuery } from "@/lib/redux/api/Landing/landingPageApi";

/* =========================================================
   TYPES
========================================================= */

type NationImage = {
  id: number | string;
  url: string;
  alt_text?: string | null;
  is_primary?: boolean;
};

type NationBlock = {
  id?: number | string;
  heading?: string | null;
  short_description?: string | null;
  description?: string | null;
  sort_order?: number;
  images?: NationImage[];
  videos?: unknown[];
};

/* =========================================================
   HELPERS — strip HTML and check for real text
========================================================= */

/**
 * Strip HTML tags and return plain text.
 * Returns "" if nothing meaningful remains.
 */
function stripHtml(html?: string | null): string {
  if (!html) return "";

  const text = html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

/**
 * Returns true only if the HTML contains real visible content
 * (e.g. "<p></p>", "<p> </p>", "<br/>" → false).
 */
function hasMeaningfulContent(html?: string | null): boolean {
  return stripHtml(html).length > 0;
}

/* =========================================================
   COLUMN SETTINGS
========================================================= */

// How far (in % of the column height) each column travels while pinned
const COLUMN_DRIFTS = [18, 26, 16, 24, 19];

// Every column always holds at least this many pictures, so the
// column is always taller than the screen + its drift and can
// never run out of images while scrolling. Fewer API images are
// simply repeated.
const MIN_PER_COLUMN = 8;

/* =========================================================
   NATION
========================================================= */

export function Nation() {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement>(null);

  const { data: landingData } = useGetLandingPageQuery();

  /* =========================================================
     CHAPTER ONE
  ========================================================= */

  const chapterOneBlock = useMemo<NationBlock | null>(() => {
    const chapterOnePage = landingData?.data?.find(
      (item: any) =>
        item?.slug === "chapter-one" || item?.title === "Chapter One"
    );

    const blocks = chapterOnePage?.blocks || [];

    return blocks.find((block: any) => block?.sort_order === 0) || null;
  }, [landingData]);

  /* =========================================================
     DYNAMIC CONTENT
  ========================================================= */

  // Heading: only use API value if it has real text — NO fallback
  const chapterHeading = useMemo(() => {
    const apiHeading = chapterOneBlock?.heading;
    return hasMeaningfulContent(apiHeading) ? stripHtml(apiHeading) : "";
  }, [chapterOneBlock]);

  // Description: strip HTML; fall back if nothing meaningful
  const chapterDescription = useMemo(() => {
    const apiDesc =
      chapterOneBlock?.description ?? chapterOneBlock?.short_description;
    return hasMeaningfulContent(apiDesc)
      ? stripHtml(apiDesc)
      : "people. One shared ambition. Before IndieKonnect was a brand, it was an observation: India does not lack talent, it lacks doorways.";
  }, [chapterOneBlock]);

  const chapterImages = useMemo<NationImage[]>(
    () =>
      (chapterOneBlock?.images || []).filter((image: any) =>
        Boolean(image?.url)
      ),
    [chapterOneBlock]
  );

  /* =========================================================
     BUILD 5 FULL COLUMNS
     - images are spread across columns (each column starts at a
       different picture so neighbours look different)
     - each column is looped until it has MIN_PER_COLUMN pictures
========================================================= */

  const nationColumns = useMemo(() => {
    const totalColumns = COLUMN_DRIFTS.length;

    return Array.from({ length: totalColumns }, (_, columnIndex) => {
      const images: NationImage[] = [];

      if (chapterImages.length) {
        const count = Math.max(
          MIN_PER_COLUMN,
          Math.ceil(chapterImages.length / totalColumns)
        );

        for (let i = 0; i < count; i++) {
          images.push(
            chapterImages[(columnIndex + i * totalColumns) % chapterImages.length]
          );
        }
      }

      return {
        images,
        drift: COLUMN_DRIFTS[columnIndex],
        // even columns slide up, odd columns slide down
        direction: columnIndex % 2 === 0 ? "up" : "down",
      } as const;
    });
  }, [chapterImages]);

  /* =========================================================
     PIN PROGRESS
     One single progress value drives BOTH the counter and the
     image columns, so scroll and images are always in sync and
     the movement happens exactly while the section is pinned.
========================================================= */

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });

  const p = useSpring(scrollYProgress, scrub.s08);

  /* =========================================================
     CORE ANIMATION
  ========================================================= */

  const value = useTransform(p, (v) => (v * 1.4).toFixed(1));
  const coreScale = useTransform(p, [0, 1], [0.82, 1]);
  const coreOpacity = useTransform(p, [0, 1], [0.4, 1]);
  const colsOpacity = useTransform(p, [0, 1], [0.1, 0.34]);

  return (
    <Section
      id="nation"
      label="The scale of the movement"
      className={styles.nation}
      ref={ref}
    >
      <div className={styles.pin}>
        {/* BACKGROUND IMAGE COLUMNS */}
        <motion.div
          className={styles.cols}
          style={{ opacity: reduced ? 0.3 : colsOpacity }}
          aria-hidden="true"
        >
          {nationColumns.map((column, columnIndex) => (
            <NationColumn
              key={columnIndex}
              progress={p}
              amount={column.drift}
              direction={column.direction}
              images={column.images}
              reduced={Boolean(reduced)}
            />
          ))}
        </motion.div>

        {/* CENTER CONTENT */}
        <div className={styles.core}>
          {chapterHeading && (
            <Eyebrow center style={{ marginBottom: 22 }}>
              {chapterHeading}
            </Eyebrow>
          )}

          <motion.p
            className={styles.count}
            style={{
              scale: reduced ? 1 : coreScale,
              opacity: reduced ? 1 : coreOpacity,
            }}
          >
            <motion.span>{reduced ? "1.4" : value}</motion.span>
            <sup>billion</sup>
          </motion.p>

          <p className={styles.sub}>{chapterDescription}</p>
        </div>
      </div>
    </Section>
  );
}

/* =========================================================
   NATION COLUMN
   The column only ever moves between 0% and -amount%, so its
   top edge never slides into view and there is never an empty
   gap. Because the column is always much taller than the
   screen, its bottom edge never shows either.
========================================================= */

function NationColumn({
  progress,
  amount,
  direction,
  images,
  reduced,
}: {
  progress: MotionValue<number>;
  amount: number;
  direction: "up" | "down";
  images: NationImage[];
  reduced: boolean;
}) {
  const y = useTransform(
    progress,
    [0, 1],
    direction === "up" ? ["0%", `-${amount}%`] : [`-${amount}%`, "0%"]
  );

  return (
    <motion.div
      className={styles.col}
      style={reduced ? undefined : { y }}
    >
      {images.map((image, index) => (
        <figure key={`${image.id}-${index}`}>
          <Image
            src={image.url}
            alt={image.alt_text || ""}
            fill
            sizes="20vw"
            loading="eager"
          />
        </figure>
      ))}
    </motion.div>
  );
}
