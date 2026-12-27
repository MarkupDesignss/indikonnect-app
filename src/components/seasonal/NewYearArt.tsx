"use client";

/* Self-contained New Year artwork: greeting card, flowers, year badge (inline SVG, no image files). */
import { useEffect, useId, useState } from "react";
import { NEW_YEAR, NY_TEXT } from "@/config/newyear.config";
import { FLORAL_BOTTOM, FLORAL_TOP } from "./florals";
import { Balloons, Bulbs } from "./NewYearParty";

type ArtProps = React.SVGProps<SVGSVGElement>;

function Gradient({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#9b1b30" />
        <stop offset=".5" stopColor="#c43a55" />
        <stop offset="1" stopColor="#9b1b30" />
      </linearGradient>
    </defs>
  );
}

/** Small year for strips, cards and logo badges. */
export function GoldYear({ text = String(NEW_YEAR), className = "ik-ny-mini-year" }: { text?: string; className?: string }) {
  const id = useId().replace(/:/g, "");
  const w = text.length * 27 + 6;
  return (
    <svg className={className} viewBox={`0 0 ${w} 48`} role="img" aria-label={text}>
      <Gradient id={id} />
      <text x={w / 2} y="38" textAnchor="middle" className="ik-ny-digits-mini" fill={`url(#${id})`}>{text}</text>
    </svg>
  );
}

/** Four-point star. */
export function Star(props: ArtProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...props}>
      <path d="M12 0Q13.5 10.5 24 12Q13.5 13.5 12 24Q10.5 13.5 0 12Q10.5 10.5 12 0Z" fill="#b8902f" />
    </svg>
  );
}

/** Cream paper, a gold frame and flowers in two corners. */
export function Backdrop() {
  return (
    <div className="ik-ny-backdrop" aria-hidden="true">
      <span className="ik-ny-frame" />
      {/* eslint-disable @next/next/no-img-element */}
      <img className="ik-ny-flora ik-ny-flora--top" src={FLORAL_TOP} alt="" />
      <img className="ik-ny-flora ik-ny-flora--bottom" src={FLORAL_BOTTOM} alt="" />
      {/* eslint-enable @next/next/no-img-element */}
      <Balloons count={18} spread={26} />
      <Bulbs className="ik-ny-bulbs--banner" />
    </div>
  );
}

/** The signed-in visitor's name, if this browser has one saved. */
function useVisitorName() {
  const [name, setName] = useState("");
  useEffect(() => {
    for (const key of ["distributor_user_data", "customer_user_data", "user_data"]) {
      try {
        const user = JSON.parse(localStorage.getItem(key) || "null");
        const found = user?.name || user?.full_name || user?.first_name;
        if (typeof found === "string" && found.trim()) return setName(found.trim());
      } catch {
        /* unreadable entry: try the next one */
      }
    }
  }, []);
  return name;
}

/** The greeting card: script heading, blessing, divider and name. */
export function Lettering() {
  const name = useVisitorName();
  return (
    <div className="ik-ny-lettering">
      <span className="ik-ny-title">
        <span>Happy</span>
        <span>New Year</span>
      </span>
      <span className="ik-ny-yearline">{NEW_YEAR}</span>
      <span className="ik-ny-blessing">{NY_TEXT.blessing}</span>
      <svg className="ik-ny-divider" viewBox="0 0 240 24" aria-hidden="true">
        <path d="M6 16H98M142 16H234" stroke="#b8902f" strokeWidth="1.5" />
        <path d="M120 2Q128 12 120 20Q112 12 120 2ZM118 21Q104 20 102 8Q115 9 118 21ZM122 21Q136 20 138 8Q125 9 122 21Z" fill="#b8902f" />
      </svg>
      <span className="ik-ny-name">{name ? `Dear ${name}` : NY_TEXT.from}</span>
    </div>
  );
}

/** Small four-point sparkle. */
export function Sparkle(props: ArtProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...props}>
      <path d="M12 0Q13.5 10.5 24 12Q13.5 13.5 12 24Q10.5 13.5 0 12Q10.5 10.5 12 0Z" fill="currentColor" />
    </svg>
  );
}
