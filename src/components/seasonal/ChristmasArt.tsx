/* Self-contained Christmas artwork (inline SVG, no assets). Every component renders nothing when CHRISTMAS_MODE is false. */
import type { SVGProps } from "react";
import { CHRISTMAS_MODE } from "@/config/christmas.config";

type ArtProps = SVGProps<SVGSVGElement>;

export function SantaHat(props: ArtProps) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <svg viewBox="0 0 64 54" aria-hidden="true" focusable="false" {...props}>
      <path d="M7 42C8 22 22 6 40 6c8 0 13 4 15 11-8-2-15 3-17 11-1 5 0 10 3 14z" fill="#d62839"/><path d="M13 40C14 26 24 14 36 11c-8 6-12 16-11 29z" fill="#b01c2e" fillOpacity=".55"/><path d="M30 12c4-3 9-4 13-3-5 2-8 5-10 9z" fill="#ff6b78" fillOpacity=".6"/><rect x="2" y="37" width="46" height="13" rx="6.5" fill="#fff"/><path d="M8 47c6 2 26 2 34 0" stroke="#dfe6ee" strokeWidth="2" strokeLinecap="round" fill="none"/><circle cx="55" cy="18" r="7.5" fill="#fff"/><circle cx="52.5" cy="15.5" r="2" fill="#eef2f7"/>
    </svg>
  );
}

export function SantaClaus(props: ArtProps) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <svg viewBox="0 0 220 240" aria-hidden="true" focusable="false" {...props}>
      <defs><linearGradient id="skRed" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ef3a4c"/><stop offset="1" stopColor="#a81426"/></linearGradient><linearGradient id="skBeard" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff"/><stop offset="1" stopColor="#dbe6f2"/></linearGradient></defs><ellipse cx="108" cy="232" rx="78" ry="7" fill="#000" fillOpacity=".18"/><path d="M28 232c0-52 28-84 80-84s80 32 80 84z" fill="url(#skRed)"/><path d="M92 150c8 10 28 10 36 0l6 82h-48z" fill="#f4f7fb"/><rect x="30" y="196" width="156" height="18" fill="#1b1b24"/><rect x="94" y="192" width="30" height="26" rx="4" fill="#f4c24a"/><rect x="101" y="199" width="16" height="12" rx="2" fill="#1b1b24"/><path d="M164 160c18-6 34-24 36-46 1-8 8-9 10-2 3 22-10 52-36 66z" fill="url(#skRed)"/><circle cx="205" cy="104" r="14" fill="#fff"/><path d="M196 100c3-6 12-6 15 0" stroke="#d7e0eb" strokeWidth="2" fill="none" strokeLinecap="round"/><path d="M62 110c-4-30 12-52 46-52s50 22 46 52c-4 26-20 36-46 36s-42-10-46-36z" fill="#f9cfa8"/><path d="M46 108c2 40 22 58 62 58s60-18 62-58c-10 14-20 20-30 14-8 8-22 12-32 12s-24-4-32-12c-10 6-20 0-30-14z" fill="url(#skBeard)"/><path d="M52 118c-10 10-8 30 6 34M164 118c10 10 8 30-6 34" stroke="#dbe6f2" strokeWidth="3" fill="none" strokeLinecap="round"/><path d="M70 116c10-8 24-6 38 2 14-8 28-10 38-2-8 18-26 20-38 12-12 8-30 6-38-12z" fill="#fff"/><path d="M78 120c8 4 18 4 26-2M132 120c-8 4-18 4-26-2" stroke="#dbe6f2" strokeWidth="2" fill="none" strokeLinecap="round"/><ellipse cx="108" cy="110" rx="9" ry="7.5" fill="#f08f86"/><circle cx="87" cy="96" r="4.2" fill="#222"/><circle cx="129" cy="96" r="4.2" fill="#222"/><circle cx="88.4" cy="94.6" r="1.4" fill="#fff"/><circle cx="130.4" cy="94.6" r="1.4" fill="#fff"/><path d="M76 84c6-6 16-6 22-1M120 83c6-5 16-5 22 1" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none"/><circle cx="76" cy="108" r="8" fill="#f4968f" fillOpacity=".55"/><circle cx="140" cy="108" r="8" fill="#f4968f" fillOpacity=".55"/><path d="M96 134c8 7 16 7 24 0" stroke="#c4546a" strokeWidth="3.5" strokeLinecap="round" fill="none"/><path d="M56 78C54 38 78 6 118 8c22 1 36 14 40 34-12-8-26-6-34 4-8 10-6 24-2 36z" fill="url(#skRed)"/><path d="M66 70C66 44 82 24 104 18c-14 14-18 34-14 54z" fill="#a81426" fillOpacity=".5"/><path d="M54 74c0-12 8-20 20-20h70c14 0 22 8 22 20 0 12-8 18-22 18H76c-12 0-22-6-22-18z" fill="#fff"/><path d="M62 82c20 4 70 4 92 0" stroke="#dbe6f2" strokeWidth="2.5" fill="none" strokeLinecap="round"/><circle cx="164" cy="38" r="15" fill="#fff"/><path d="M156 33c4-6 12-6 16 0" stroke="#d7e0eb" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
    </svg>
  );
}

export function SantaSleigh(props: ArtProps) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <svg viewBox="0 -36 660 256" aria-hidden="true" focusable="false" {...props}>
      <defs><linearGradient id="slRed" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f04a5a"/><stop offset="1" stopColor="#a51628"/></linearGradient><radialGradient id="slNose"><stop offset="0" stopColor="#fff" stopOpacity=".95"/><stop offset=".35" stopColor="#ff4a4a" stopOpacity=".9"/><stop offset="1" stopColor="#ff4a4a" stopOpacity="0"/></radialGradient></defs><g fill="#ffe9a8"><circle cx="14" cy="128" r="2.4" fillOpacity=".9"/><circle cx="30" cy="116" r="1.8" fillOpacity=".7"/><circle cx="46" cy="136" r="2.8" fillOpacity=".85"/><circle cx="66" cy="120" r="2" fillOpacity=".6"/><circle cx="84" cy="140" r="2.4" fillOpacity=".8"/><circle cx="104" cy="124" r="1.6" fillOpacity=".6"/><path d="M24 100l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fillOpacity=".9"/><path d="M58 154l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fillOpacity=".8"/></g><g transform="translate(-52 8)"><path d="M150 98c-6-26 14-46 40-40 20 4 30 20 28 40-2 14-6 22-6 22h-54s-6-8-8-22z" fill="#a9703c"/><path d="M156 92c8-16 30-20 46-8" stroke="#8a5528" strokeWidth="3" fill="none" strokeLinecap="round"/><path d="M176 60c2-10 10-14 18-12" stroke="#8a5528" strokeWidth="4" fill="none" strokeLinecap="round"/><rect x="166" y="46" width="22" height="20" rx="3" fill="#2f9e63" transform="rotate(-12 177 56)"/><path d="M175 46l-8 -6M181 46l8-6" stroke="#f4c24a" strokeWidth="3" strokeLinecap="round"/><rect x="196" y="52" width="18" height="18" rx="3" fill="#4c8dff" transform="rotate(10 205 61)"/><rect x="203" y="52" width="4" height="18" fill="#fff" transform="rotate(10 205 61)"/></g><path d="M118 118c-10-4-14-14-8-20 4-4 10-2 12 2 6 12 24 16 70 16h74c10 0 18 8 14 18-6 14-20 22-42 26H156c-24 0-40-10-38-42z" fill="url(#slRed)"/><path d="M130 126c20 8 60 10 140 6" stroke="#f4c24a" strokeWidth="4" fill="none" strokeLinecap="round"/><path d="M104 188c10 10 40 12 170 12 40 0 64-8 74-32 3-8-6-12-12-6-12 12-30 18-56 18H140c-20 0-30-4-36-12-5-6-14-2-10 6z" fill="#f4c24a"/><path d="M146 168v18M196 168v18M246 168v18" stroke="#c99a2e" strokeWidth="4" strokeLinecap="round"/><g transform="translate(-92 -44) scale(1.4)"><circle cx="230" cy="86" r="22" fill="#f9cfa8"/><path d="M206 98c4 22 14 30 24 30s20-8 24-30c-10 8-16 8-24 4-8 4-14 4-24-4z" fill="#fff"/><path d="M214 94c6-6 12-6 16-2 4-4 10-4 16 2-4 10-10 10-16 6-6 4-12 4-16-6z" fill="#fff"/><circle cx="222" cy="82" r="2.4" fill="#222"/><circle cx="240" cy="82" r="2.4" fill="#222"/><ellipse cx="231" cy="89" rx="4.2" ry="3.6" fill="#f08f86"/><path d="M208 76c-2-24 12-38 30-36 12 1 20 10 20 22-6-4-13-2-17 3-3 4-3 9-1 13z" fill="#d62839"/><path d="M206 76c0-8 5-12 12-12h30c7 0 12 4 12 12s-5 10-12 10h-30c-7 0-12-2-12-10z" fill="#fff"/><circle cx="260" cy="48" r="8" fill="#fff"/><path d="M206 122c0-18 12-28 26-28s26 10 26 28v6h-52z" fill="#d62839"/><path d="M258 112l30-34" stroke="#d62839" strokeWidth="14" strokeLinecap="round"/><circle cx="292" cy="74" r="8.5" fill="#fff"/></g><path d="M292 76C330 80 354 96 392 110M290 128c40-4 66-2 108-4" stroke="#f4c24a" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeDasharray="1 0"/><g transform="translate(330 20)"><path d="M18 92c-8-18 0-34 20-36l54-4c20-2 34 10 34 24 0 18-14 30-36 30H40c-10 0-18-6-22-14z" fill="#9a6232"/><path d="M110 52c8-18 22-30 34-34l8 12-14 16c-6 8-10 14-14 20z" fill="#9a6232"/><ellipse cx="156" cy="22" rx="16" ry="11" fill="#a96d3a" transform="rotate(-24 156 22)"/><path d="M146 10c-2-10-8-14-16-14M146 10c2-12 10-18 18-16M138 2c-6-2-10-1-14 4M162 -2c4-6 10-8 14-6" stroke="#6b3f1a" strokeWidth="3.2" strokeLinecap="round" fill="none"/><circle cx="154" cy="18" r="2.2" fill="#222"/><circle cx="168" cy="26" r="3.6" fill="#3a2414"/><path d="M50 96l-34 22 6 8 40-18zM96 100l-36 26 8 6 40-22zM118 96l32 22 8-8-32-24zM84 100l24 28 10-6-18-30z" fill="#7d4c23"/><path d="M18 84c-8-2-12-8-10-14 6 2 12 4 18 10z" fill="#fff"/><path d="M112 66c12-4 22-10 28-18" stroke="#f4c24a" strokeWidth="3" fill="none"/><circle cx="70" cy="76" r="8" fill="#f4c24a"/><circle cx="70" cy="76" r="4" fill="#c99a2e"/></g><g transform="translate(448 -4)"><path d="M18 92c-8-18 0-34 20-36l54-4c20-2 34 10 34 24 0 18-14 30-36 30H40c-10 0-18-6-22-14z" fill="#b2733f"/><path d="M110 52c8-18 22-30 34-34l8 12-14 16c-6 8-10 14-14 20z" fill="#b2733f"/><ellipse cx="156" cy="22" rx="16" ry="11" fill="#c28350" transform="rotate(-24 156 22)"/><path d="M146 10c-2-10-8-14-16-14M146 10c2-12 10-18 18-16M138 2c-6-2-10-1-14 4M162 -2c4-6 10-8 14-6" stroke="#6b3f1a" strokeWidth="3.2" strokeLinecap="round" fill="none"/><circle cx="154" cy="18" r="2.2" fill="#222"/><circle cx="169" cy="26" r="16" fill="url(#slNose)"/><circle cx="169" cy="26" r="5.2" fill="#ff3b3b"/><path d="M50 96l-38 18 4 9 44-12zM96 100l-40 22 6 8 44-18zM118 96l34 22 8-8-34-24zM84 100l26 26 10-6-20-28z" fill="#8f5a2c"/><path d="M18 84c-8-2-12-8-10-14 6 2 12 4 18 10z" fill="#fff"/><path d="M112 66c12-4 22-10 28-18" stroke="#f4c24a" strokeWidth="3" fill="none"/><circle cx="70" cy="76" r="8" fill="#f4c24a"/><circle cx="70" cy="76" r="4" fill="#c99a2e"/><circle cx="150" cy="34" r="7" fill="#d62839"/><circle cx="150" cy="34" r="2.4" fill="#f4c24a"/></g>
    </svg>
  );
}

export function XmasTree(props: ArtProps) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <svg viewBox="0 0 120 160" aria-hidden="true" focusable="false" {...props}>
      <path d="M52 128h16v26H52z" fill="#8a5528"/><path d="M60 38 28 82h16L18 116h26L12 134h96L76 116h26L76 82h16z" fill="#14804f"/><path d="M60 38 44 82h16zM44 116 28 134h32z" fill="#0d6a40"/><path d="M60 38 28 82h16L18 116h26L12 134h96L76 116h26L76 82h16z" fill="none" stroke="#0a4f31" strokeWidth="2" strokeLinejoin="round"/><path d="M24 80q36 14 72 0M17 114q43 16 86 0" stroke="#fff" strokeOpacity=".9" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="1 7"/><path d="M60 8l5.5 12 13 1.6-9.6 9 2.6 13L60 37.200 48.500 43.600l2.600-13-9.600-9 13-1.600z" fill="#ffd75a"/><circle cx="50" cy="96" r="4.5" fill="#e63946"/><circle cx="72" cy="104" r="4.5" fill="#ffd75a"/><circle cx="60" cy="70" r="4" fill="#4c8dff"/><circle cx="34" cy="126" r="4.5" fill="#ffd75a"/><circle cx="86" cy="127" r="4.5" fill="#e63946"/><circle cx="60" cy="122" r="4" fill="#fff"/><path d="M10 134c12-8 24-4 34-6 10 4 22 4 32 0 12 3 24-2 34 6z" fill="#fff"/>
    </svg>
  );
}

export function Snowman(props: ArtProps) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <svg viewBox="0 0 110 150" aria-hidden="true" focusable="false" {...props}>
      <ellipse cx="55" cy="144" rx="42" ry="5" fill="#000" fillOpacity=".14"/><circle cx="55" cy="108" r="34" fill="#fff"/><circle cx="55" cy="62" r="25" fill="#fff"/><path d="M30 110a34 34 0 0 0 50 22 34 34 0 0 1-50-22z" fill="#dfe9f5"/><path d="M36 66a25 25 0 0 0 36 18 25 25 0 0 1-36-18z" fill="#dfe9f5"/><path d="M30 80c16 10 34 10 50 0l2 8c-18 12-36 12-54 0z" fill="#d62839"/><path d="M72 84l6 22-10 2-4-18z" fill="#d62839"/><rect x="34" y="28" width="42" height="7" rx="3" fill="#222"/><rect x="42" y="8" width="26" height="24" rx="3" fill="#2b2b36"/><rect x="42" y="22" width="26" height="6" fill="#d62839"/><circle cx="47" cy="58" r="3" fill="#222"/><circle cx="63" cy="58" r="3" fill="#222"/><path d="M55 64l16 4-16 3z" fill="#ff8a1f"/><path d="M44 74q11 8 22 0" stroke="#222" strokeWidth="2.200" fill="none" strokeLinecap="round" strokeDasharray="1 5"/><circle cx="55" cy="100" r="3" fill="#222"/><circle cx="55" cy="114" r="3" fill="#222"/><circle cx="55" cy="128" r="3" fill="#222"/><path d="M24 98L5 82M5 82l-4-8M5 82l8-2M86 98l19-16M105 82l4-8M105 82l-8-2" stroke="#7a4a22" strokeWidth="3" strokeLinecap="round" fill="none"/>
    </svg>
  );
}

export function GiftBox(props: ArtProps) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <svg viewBox="0 0 80 80" aria-hidden="true" focusable="false" {...props}>
      <rect x="10" y="34" width="60" height="42" rx="4" fill="#d62839"/><rect x="6" y="26" width="68" height="14" rx="4" fill="#ef4456"/><rect x="34" y="26" width="12" height="50" fill="#ffd75a"/><path d="M40 26C22 26 18 8 28 8c8 0 12 10 12 18zM40 26c18 0 22-18 12-18-8 0-12 10-12 18z" fill="#ffd75a" stroke="#d9a92b" strokeWidth="2" strokeLinejoin="round"/><circle cx="40" cy="26" r="4" fill="#d9a92b"/>
    </svg>
  );
}

export function CandyCane(props: ArtProps) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <svg viewBox="0 0 50 90" aria-hidden="true" focusable="false" {...props}>
      <path d="M14 88V30C14 8 44 6 44 28" stroke="#fff" strokeWidth="11" fill="none" strokeLinecap="round"/><path d="M14 88V30C14 8 44 6 44 28" stroke="#d62839" strokeWidth="11" fill="none" strokeLinecap="round" strokeDasharray="7 9"/><path d="M14 88V30C14 8 44 6 44 28" stroke="#ffffff" strokeOpacity=".35" strokeWidth="3" fill="none" strokeLinecap="round" transform="translate(-2 -1)"/>
    </svg>
  );
}

export function Holly(props: ArtProps) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <svg viewBox="0 0 80 50" aria-hidden="true" focusable="false" {...props}>
      <path d="M40 30C32 14 14 8 4 14c4 12 18 22 36 16zM40 30c8-16 26-22 36-16-4 12-18 22-36 16z" fill="#14804f"/><path d="M40 30C30 22 18 18 10 16M40 30c10-8 22-12 30-14" stroke="#0a4f31" strokeWidth="1.500" fill="none"/><circle cx="34" cy="34" r="6" fill="#d62839"/><circle cx="46" cy="34" r="6" fill="#d62839"/><circle cx="40" cy="42" r="6" fill="#e63946"/><circle cx="32.500" cy="32" r="1.800" fill="#fff" fillOpacity=".7"/><circle cx="44.500" cy="32" r="1.800" fill="#fff" fillOpacity=".7"/><circle cx="38.500" cy="40" r="1.800" fill="#fff" fillOpacity=".7"/>
    </svg>
  );
}

export function Ornament(props: ArtProps) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <svg viewBox="0 0 50 70" aria-hidden="true" focusable="false" {...props}>
      <path d="M25 0v14" stroke="#d9a92b" strokeWidth="2"/><rect x="19" y="12" width="12" height="8" rx="2" fill="#f4c24a"/><circle cx="25" cy="44" r="23" fill="#d62839"/><path d="M4 40q21 12 42 0" stroke="#ffd75a" strokeWidth="3" fill="none"/><path d="M6 52q19 10 38 0" stroke="#ffd75a" strokeWidth="3" fill="none"/><ellipse cx="17" cy="34" rx="5" ry="8" fill="#fff" fillOpacity=".4" transform="rotate(25 17 34)"/>
    </svg>
  );
}

export function Wreath(props: ArtProps) {
  if (!CHRISTMAS_MODE) return null;
  return (
    <svg viewBox="0 0 120 130" aria-hidden="true" focusable="false" {...props}>
      <circle cx="60" cy="62" r="44" stroke="#14804f" strokeWidth="22" fill="none"/><circle cx="60" cy="62" r="44" stroke="#0d6a40" strokeWidth="22" fill="none" strokeDasharray="3 9"/><circle cx="60" cy="62" r="52" stroke="#2fb374" strokeWidth="2" fill="none" strokeDasharray="2 6"/><g fill="#d62839"><circle cx="30" cy="38" r="5"/><circle cx="34" cy="46" r="5"/><circle cx="92" cy="86" r="5"/><circle cx="86" cy="93" r="5"/><circle cx="60" cy="108" r="4"/></g><g fill="#fff" fillOpacity=".9"><circle cx="76" cy="22" r="3.500"/><circle cx="20" cy="70" r="3.500"/><circle cx="100" cy="56" r="3.500"/></g><path d="M60 100c-14 0-22 6-24 18l24-8 24 8c-2-12-10-18-24-18z" fill="#d62839"/><path d="M60 104c-4 0-6 3-6 6s2 5 6 5 6-2 6-5-2-6-6-6z" fill="#f04a5a"/>
    </svg>
  );
}
