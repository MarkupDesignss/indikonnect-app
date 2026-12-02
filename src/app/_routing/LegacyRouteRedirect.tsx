"use client";

import { useEffect } from "react";
import Link from "next/link";

interface Props {
  from: string;
  to: string;
}

/** Browser fallback for old links, including static-export hosting. */
export default function LegacyRouteRedirect({ from, to }: Props) {
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    const path = pathname.replace(/\/+$/, "");
    // Preserve an optional Next.js basePath without guessing its value.
    if (!path.endsWith(from)) return;
    const base = path.slice(0, -from.length);
    const trailing = pathname.endsWith("/") ? "/" : "";
    const target = `${base}${to}${trailing}${search}${hash}`;
    window.location.replace(target);
  }, [from, to]);

  return (
    <main>
      <p role="status">Redirecting to the updated page…</p>
      <Link href={to}>Continue</Link>
    </main>
  );
}
