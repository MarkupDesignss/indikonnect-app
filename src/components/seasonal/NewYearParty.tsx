/* Flying balloons and light bulbs (inline SVG and CSS, no image files). */
import { useId } from "react";
import { fx } from "@/config/newyear.config";

const COLORS = ["#c2183a", "#ee829f", "#d4a62a", "#7fa08c", "#e0567c", "#9b1b30"];

function Balloon({ color, style }: { color: string; style: React.CSSProperties }) {
  const id = useId().replace(/:/g, "");
  return (
    <span className="ik-ny-balloon" style={style}>
      <svg viewBox="0 0 60 130">
        <defs>
          <radialGradient id={id} cx=".35" cy=".3" r=".75">
            <stop offset="0" stopColor="#fff" />
            <stop offset=".3" stopColor={color} stopOpacity=".85" />
            <stop offset="1" stopColor={color} />
          </radialGradient>
        </defs>
        <path d="M30 76C22 92 40 100 30 112C24 120 32 126 30 130" fill="none" stroke="#b09a7a" strokeWidth="1.2" />
        <path d="M30 2C46 2 57 16 57 33C57 53 41 70 30 72C19 70 3 53 3 33C3 16 14 2 30 2Z" fill={`url(#${id})`} />
        <path d="M30 71L25 79H35Z" fill={color} />
      </svg>
    </span>
  );
}

/**
 * Balloons that keep rising. They stay near the left and right edges
 * (`spread` = how far in, as a percentage) so the middle stays readable.
 */
export function Balloons({ count = 8, spread = 24, className = "" }: { count?: number; spread?: number; className?: string }) {
  if (!fx("balloons")) return null;
  return (
    <div className={`ik-ny-balloons ${className}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const inset = 1 + ((i * 37) % 100) / 100 * spread;
        const time = 10 + ((i * 13) % 8);
        return (
          <Balloon
            key={i}
            color={COLORS[i % COLORS.length]}
            style={{
              [i % 2 ? "right" : "left"]: `${inset}%`,
              animationDuration: `${time}s`,
              animationDelay: `${-((i * 0.618) % 1) * time}s`,
              scale: String(0.7 + ((i * 29) % 10) / 22),
            }}
          />
        );
      })}
    </div>
  );
}

/** A sagging wire of blinking bulbs. */
export function Bulbs({ count = 36, className = "" }: { count?: number; className?: string }) {
  if (!fx("lights")) return null;
  return (
    <div className={`ik-ny-bulbs ${className}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={{
            color: COLORS[i % 4],
            marginTop: `${Math.round(Math.abs(Math.sin((i / 6) * Math.PI)) * 5)}px`,
            animationDelay: `${(i % 4) * -0.4}s`,
          }}
        />
      ))}
    </div>
  );
}
