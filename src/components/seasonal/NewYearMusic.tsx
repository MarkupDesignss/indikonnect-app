"use client";

import { useEffect } from "react";
import { REPLAY_EVENT } from "./NewYearReplay";

export const MUSIC_EVENT = "ik-ny-music-started";

// Once per document load; a hard refresh resets this flag.
let played = false;

/**
 * Plays the New Year tune with no button: immediately if the browser allows it,
 * otherwise on the visitor's first click, tap or key press anywhere.
 */
export default function NewYearMusic() {
  useEffect(() => {
    let alive = true;
    let player: HTMLAudioElement | null = null;
    const events = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;
    const detach = () => events.forEach((e) => window.removeEventListener(e, start, true));

    function start() {
      if (!alive || !player || played) return;
      // Called directly inside the gesture, so the browser lets it through.
      void player.play().then(() => {
        if (!alive || played) return;
        played = true;
        detach();
        window.dispatchEvent(new Event(MUSIC_EVENT));
      }).catch(() => {
        /* still blocked: the next interaction retries */
      });
    }

    const replay = () => {
      if (!player) return;
      player.currentTime = 0;
      void player.play().catch(() => {});
    };

    void import("./newYearTune").then(({ NEW_YEAR_TUNE }) => {
      if (!alive) return;
      player = new Audio(NEW_YEAR_TUNE);
      player.volume = 0.55;
      window.addEventListener(REPLAY_EVENT, replay);
      if (played) return;
      events.forEach((e) => window.addEventListener(e, start, { capture: true, passive: true }));
      start();
    });

    return () => {
      alive = false;
      detach();
      window.removeEventListener(REPLAY_EVENT, replay);
      player?.pause();
    };
  }, []);

  return null;
}
