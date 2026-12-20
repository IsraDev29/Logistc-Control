import { TRPCError } from "@trpc/server";
import type { Request } from "express";

type Bucket = {
  hits: number[];
};

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

export function getClientIp(req?: Pick<Request, "headers" | "ip" | "socket">): string {
  const forwarded = req?.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim().length > 0) {
    return forwarded.split(",")[0]!.trim().slice(0, 64);
  }
  const cfIp = req?.headers?.["cf-connecting-ip"];
  if (typeof cfIp === "string" && cfIp.trim().length > 0) {
    return cfIp.trim().slice(0, 64);
  }
  if (typeof req?.ip === "string" && req.ip.length > 0) {
    return req.ip.slice(0, 64);
  }
  return req?.socket?.remoteAddress?.slice(0, 64) || "unknown";
}

function pruneBuckets(now: number, windowMs: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    const active = bucket.hits.filter((ts) => now - ts < windowMs);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      bucket.hits = active;
    }
  }
  // If still oversized under heavy flood, evict oldest entries deterministically.
  if (buckets.size >= MAX_BUCKETS) {
    const overflow = buckets.size - MAX_BUCKETS + 1000;
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

export function enforceRateLimit(options: {
  key: string;
  limit: number;
  windowMs: number;
  message?: string;
}) {
  const now = Date.now();
  pruneBuckets(now, options.windowMs);

  const existing = buckets.get(options.key);
  const recent = (existing?.hits ?? []).filter((ts) => now - ts < options.windowMs);

  if (recent.length >= options.limit) {
    buckets.set(options.key, { hits: recent });
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: options.message ?? "Demasiados intentos. Espera un momento antes de volver a intentar.",
    });
  }

  recent.push(now);
  buckets.set(options.key, { hits: recent });
}

export function resetRateLimitsForTests() {
  buckets.clear();
}
