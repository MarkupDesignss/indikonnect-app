"use client";

import { usePathname } from "next/navigation";
import { NY_TEXT, fx, pageWish } from "@/config/newyear.config";
import { GoldYear, Star } from "./NewYearArt";
import { Balloons, Bulbs } from "./NewYearParty";

/** Page-wise greeting strip. The wording follows the current route. */
export default function NewYearRibbon() {
  const pathname = usePathname();
  // The home page already has the full banner.
  if (!fx("ribbon") || pathname?.replace(/\/+$/, "") === "/home") return null;
  return (
    <div className="ik-ny-ribbon ik-ny-night" role="note">
      <Bulbs count={24} className="ik-ny-bulbs--strip" />
      <Balloons count={8} spread={16} />
      <Star className="ik-ny-ribbon-star" />
      <GoldYear />
      <div className="ik-ny-ribbon-text">
        <strong>Happy New Year</strong>
        <span>{pageWish(pathname)}</span>
      </div>
      <Star className="ik-ny-ribbon-star" />
    </div>
  );
}
