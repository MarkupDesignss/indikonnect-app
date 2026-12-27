"use client";

import { useEffect, useState } from "react";
import { NY_TEXT } from "@/config/newyear.config";
import { useAppStore } from "@/lib/redux/hooks";
import { NY_API_EVENT, type NewYearApiDetail } from "@/lib/redux/newYearMessages";
import { GoldYear } from "./NewYearArt";

/** New Year card shown after a successful action (cart, order, profile and so on). */
export default function NewYearApiCard() {
  const store = useAppStore();
  const [card, setCard] = useState<{ id: number; line: string } | null>(null);

  useEffect(() => {
    let wait: number | undefined;
    const onApi = (event: Event) => {
      const { endpoint, message } = (event as CustomEvent<NewYearApiDetail>).detail;
      const known = NY_TEXT.actions[endpoint];
      // Background calls (stock checks, tree expansion...) have no line and no message.
      if ((NY_TEXT.silentActions as readonly string[]).includes(endpoint) || (!known && !message)) return;
      window.clearTimeout(wait);
      // Wait a moment: if the app already shows a toast, don't repeat its words.
      wait = window.setTimeout(() => {
        const toasting = store.getState().toast.show;
        setCard({ id: Date.now(), line: known || (!toasting && message) || NY_TEXT.defaultAction });
      }, 250);
    };
    window.addEventListener(NY_API_EVENT, onApi);
    return () => {
      window.clearTimeout(wait);
      window.removeEventListener(NY_API_EVENT, onApi);
    };
  }, [store]);

  useEffect(() => {
    if (!card) return;
    const timer = window.setTimeout(() => setCard(null), 3800);
    return () => window.clearTimeout(timer);
  }, [card]);

  if (!card) return null;
  return (
    <div key={card.id} className="ik-ny-api" role="status">
      <GoldYear className="ik-ny-api-year" />
      <div>
        <strong>{NY_TEXT.greeting}!</strong>
        <span>{card.line}</span>
      </div>
      <button type="button" aria-label="Close greeting" onClick={() => setCard(null)}>×</button>
    </div>
  );
}
