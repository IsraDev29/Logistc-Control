import type { Express, Request, Response, NextFunction } from "express";

const ALLOWED_HEADERS = "Content-Type, Authorization, X-Requested-With, trpc-accept, x-trpc-source";
const ALLOWED_METHODS = "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS";

export function parseAllowedOrigins(raw = process.env.FRONTEND_ORIGIN ?? "") {
  return raw
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export function isAllowedOrigin(origin: string | undefined, allowed = parseAllowedOrigins()) {
  if (!origin) return false;
  return allowed.includes(origin.replace(/\/+$/, ""));
}

export function corsMiddleware(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  const allowed = parseAllowedOrigins();

  if (origin && isAllowedOrigin(origin, allowed)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", ALLOWED_HEADERS);
    res.setHeader("Access-Control-Allow-Methods", ALLOWED_METHODS);
    res.setHeader("Access-Control-Max-Age", "600");
  }

  if (req.method === "OPTIONS") {
    if (origin && !isAllowedOrigin(origin, allowed)) {
      res.status(403).json({ error: "Origen no permitido." });
      return;
    }
    res.status(204).end();
    return;
  }

  next();
}

export function applyCors(app: Express) {
  app.use(corsMiddleware);
}
