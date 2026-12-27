"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NEW_YEAR, NY_TEXT } from "@/config/newyear.config";
import { REPLAY_EVENT } from "./NewYearReplay";
import { MUSIC_EVENT } from "./NewYearMusic";
import { useShow } from "./useShow";
import { Backdrop, Lettering } from "./NewYearArt";

const SEEN_KEY = `ik-ny-${NEW_YEAR}-intro`;
const LENGTH_MS = 14000;

function Stage({ onClose }: { onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0);
  useShow(canvas, true, { rate: 0.09, rockets: 0.95, power: 1.1 });

  // The greeting restarts in step with the music if it begins on a first tap.
  useEffect(() => {
    const sync = () => setRun((n) => n + 1);
    window.addEventListener(MUSIC_EVENT, sync);
    return () => window.removeEventListener(MUSIC_EVENT, sync);
  }, []);

  // Closes by itself.
  useEffect(() => {
    const id = window.setTimeout(onClose, LENGTH_MS);
    return () => window.clearTimeout(id);
  }, [run, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="ik-ny-intro ik-ny-night" role="dialog" aria-modal="true" aria-label={NY_TEXT.intro.label}>
      <Backdrop />
      <canvas ref={canvas} aria-hidden="true" />
      <div className="ik-ny-intro-center">
        <Lettering key={run} />
        <div className="ik-ny-hero-cta">
          <button type="button" className="ik-ny-btn ik-ny-btn--main" autoFocus onClick={onClose}>{NY_TEXT.intro.skip}</button>
        </div>
      </div>
    </div>
  );
}

/** Opens once per browser session, and again from the banner's replay button. */
export default function NewYearIntro({ auto }: { auto: boolean }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const replay = () => setOpen(true);
    window.addEventListener(REPLAY_EVENT, replay);
    return () => window.removeEventListener(REPLAY_EVENT, replay);
  }, []);

  useEffect(() => {
    if (!auto) return;
    try {
      if (sessionStorage.getItem(SEEN_KEY)) return;
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* storage blocked: show once per page load */
    }
    setOpen(true);
  }, [auto]);

  return open ? <Stage onClose={close} /> : null;
}
