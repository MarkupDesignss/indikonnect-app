"use client";

import { useEffect } from "react";
import { fx } from "@/config/christmas.config";
import { JINGLE_AUDIO } from "./jingleAudio";

// Once per document load; a hard refresh resets this module flag.
let played = false;

export default function ChristmasAudio() {
  useEffect(() => {
    if (!fx("welcomeAudio") || played) return;

    const audio = new Audio(JINGLE_AUDIO);
    audio.preload = "auto";
    audio.volume = 0.32;
    audio.loop = false;
    let active = true;

    const events = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;

    function detach() {
      for (const event of events) {
        window.removeEventListener(event, onGesture, true);
      }
    }

    function start() {
      if (!active || played) return;
      // Call directly in the gesture handler so user activation is retained.
      void audio.play().then(() => {
        if (!active) {
          audio.pause();
          return;
        }
        played = true;
        detach();
      }).catch((error: unknown) => {
        if (!active || played) return;
        if (error instanceof DOMException &&
            (error.name === "NotAllowedError" || error.name === "AbortError")) return;
        console.warn("Christmas audio playback failed:", error);
      });
    }

    function onGesture(event: Event) {
      if (event.isTrusted) start();
    }

    for (const event of events) {
      window.addEventListener(event, onGesture, { capture: true, passive: true });
    }

    // Try immediately; if blocked, the next allowed interaction retries.
    start();

    return () => {
      active = false;
      detach();
      audio.pause();
    };
  }, []);

  return null;
}
