/**
 * One place for every API success message: watches RTK Query mutations and
 * announces them to the New Year message card. Server data is never changed.
 */
import type { Middleware } from "@reduxjs/toolkit";
import { fx } from "@/config/newyear.config";

export const NY_API_EVENT = "ik-ny-api";

export type NewYearApiDetail = { endpoint: string; message: string };

export const newYearMessages: Middleware = () => (next) => (action) => {
  const result = next(action);
  const a = action as { type?: string; payload?: unknown; meta?: { arg?: { endpointName?: string } } };
  if (fx("apiGreetings") && typeof window !== "undefined" && a.type?.endsWith("/executeMutation/fulfilled")) {
    const data = a.payload as { message?: unknown; success?: unknown; status?: unknown } | null;
    // A 200 reply can still say "failed": those are not celebrated.
    if (data?.success !== false && data?.status !== false && data?.status !== "error") {
      const detail: NewYearApiDetail = {
        endpoint: a.meta?.arg?.endpointName ?? "",
        message: typeof data?.message === "string" ? data.message : "",
      };
      window.dispatchEvent(new CustomEvent(NY_API_EVENT, { detail }));
    }
  }
  return result;
};
