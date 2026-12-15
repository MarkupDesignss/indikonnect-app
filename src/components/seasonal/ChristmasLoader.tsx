import { CHRISTMAS_MODE, fx } from "@/config/christmas.config";
import { Ornament, SantaHat } from "./ChristmasArt";

/** Swinging ornament + snowflakes. Drop-in replacement for the Lottie loader. */
export default function ChristmasLoader({ className = "", label = "Loading…" }: { className?: string; label?: string }) {
  if (!CHRISTMAS_MODE || !fx("loader")) return null;
  return (
    <div className={`ik-xmas-loader ${className}`} role="status" aria-live="polite">
      <div className="ik-xmas-loader-swing" aria-hidden="true">
        <Ornament className="ik-xmas-loader-orn" />
        <SantaHat className="ik-xmas-loader-hat" />
      </div>
      <div className="ik-xmas-loader-dots" aria-hidden="true"><i /><i /><i /></div>
      <span className="ik-xmas-loader-text">{label}</span>
    </div>
  );
}
