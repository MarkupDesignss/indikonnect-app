"use client";

import { useEffect, useState } from "react";
import { CHRISTMAS_DATE, CHRISTMAS_MODE } from "@/config/christmas.config";

type Left = { d: number; h: number; m: number; s: number } | "today" | "past";

function compute(now: Date): Left {
  const y = now.getFullYear();
  const target = new Date(y, CHRISTMAS_DATE.month - 1, CHRISTMAS_DATE.day, 0, 0, 0);
  const end = new Date(y, CHRISTMAS_DATE.month - 1, CHRISTMAS_DATE.day + 1, 0, 0, 0);
  if (now >= end) return "past";
  if (now >= target) return "today";
  const ms = target.getTime() - now.getTime();
  return {
    d: Math.floor(ms / 86400000),
    h: Math.floor(ms / 3600000) % 24,
    m: Math.floor(ms / 60000) % 60,
    s: Math.floor(ms / 1000) % 60,
  };
}

const two = (n: number) => String(n).padStart(2, "0");

function Countdown() {
  const [left, setLeft] = useState<Left | null>(null);

  useEffect(() => {
    const tick = () => setLeft(compute(new Date()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!left) return <div className="ik-xmas-count ik-xmas-count--ghost" aria-hidden="true" />;
  if (left === "today") return <div className="ik-xmas-count-msg">🎄 It&apos;s Christmas Day! Merry Christmas 🎅</div>;
  if (left === "past") return <div className="ik-xmas-count-msg">✨ Happy Holidays &amp; a Happy New Year ✨</div>;

  const cells: [string, number][] = [
    ["Days", left.d],
    ["Hrs", left.h],
    ["Min", left.m],
    ["Sec", left.s],
  ];
  return (
    <div className="ik-xmas-count" role="timer" aria-label="Time left until Christmas">
      {cells.map(([label, v]) => (
        <div key={label} className="ik-xmas-count-cell">
          <b>{two(v)}</b>
          <small>{label}</small>
        </div>
      ))}
    </div>
  );
}

export default function ChristmasCountdown() {
  if (!CHRISTMAS_MODE) return null;
  return <Countdown />;
}
