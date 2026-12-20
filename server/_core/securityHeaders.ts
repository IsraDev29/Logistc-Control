import type { Express, RequestHandler } from "express";
import { ENV } from "./env";

export const securityHeadersMiddleware: RequestHandler = (req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  // Keep allow-popups so Google Identity Services popups/buttons work cleanly.
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("X-DNS-Prefetch-Control", "off");

  if (ENV.isProduction) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  if (req.path.startsWith("/api/")) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
  }

  next();
};

export function applySecurityHeaders(app: Express) {
  app.disable("x-powered-by");
  app.use(securityHeadersMiddleware);
}
