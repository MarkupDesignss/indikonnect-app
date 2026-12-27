import { NEW_YEAR, NY_TEXT } from "@/config/newyear.config";

/** Spinning moonlight ring around the year. Drop-in replacement for the Lottie loader. */
export default function NewYearLoader({ className = "", label = NY_TEXT.loader }: { className?: string; label?: string }) {
  return (
    <div className={`ik-ny-loader ${className}`} role="status" aria-live="polite">
      <div className="ik-ny-loader-ring" aria-hidden="true">
        <i />
        <b>{NEW_YEAR}</b>
      </div>
      <span>{label}</span>
    </div>
  );
}
