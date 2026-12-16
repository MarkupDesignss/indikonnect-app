"use client";

import { useEffect, useState } from "react";
import { JINGLE_AUDIO } from "./jingleAudio";

// Root layout persists during client-side navigation. A full reload resets this flag.
let played = false;
export default function ChristmasAudio() {
  const [blocked, setBlocked] = useState(false);
  const [retry, setRetry] = useState<(() => void) | null>(null);
  useEffect(() => {
    if (played) return;
    const audio = new Audio(JINGLE_AUDIO);
    audio.volume = .32;
    let active = true;
    let pending = false;
    const detach = () => {
      window.removeEventListener("pointerdown", gesture);
      window.removeEventListener("keydown", gesture);
    };
    const start = () => {
      if (!active || played || pending) return;
      pending = true;
      void audio.play().then(() => {
        if (!active) { audio.pause(); return; }
        played = true;
        setBlocked(false);
        detach();
      }).catch(() => {
        if (active && !played) setBlocked(true);
      }).finally(() => { pending = false; });
    };
    function gesture(event: Event) {
      if (event.isTrusted) start();
    }
    window.addEventListener("pointerdown", gesture, { passive: true });
    window.addEventListener("keydown", gesture);
    setRetry(() => start);
    start();
    return () => {
      active = false;
      detach();
      audio.pause();
    };
  }, []);
  if (!blocked) return null;
  return <button type="button" className="ik-xmas-audio" onClick={() => retry?.()} aria-label="Play twenty-second Christmas jingle">♫ Play Christmas bells</button>;
}
