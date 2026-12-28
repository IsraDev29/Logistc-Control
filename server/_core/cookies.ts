import type { CookieOptions, Request } from "express";
import { ENV } from "./env";

function resolveSameSite(): CookieOptions["sameSite"] {
  const configured = (process.env.COOKIE_SAMESITE ?? "").trim().toLowerCase();
  if (configured === "none" || configured === "lax" || configured === "strict") {
    return configured;
  }
  // Cloudflare (frontend) and Railway (API) are different sites in production.
  if (ENV.isProduction && (process.env.FRONTEND_ORIGIN ?? "").trim()) {
    return "none";
  }
  return "lax";
}

export function getSessionCookieOptions(_req: Request): CookieOptions {
  const sameSite = resolveSameSite();
  return {
    httpOnly: true,
    path: "/",
    sameSite,
    secure: sameSite === "none" || ENV.isProduction,
  };
}
