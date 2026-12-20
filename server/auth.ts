import { jwtVerify, SignJWT } from "jose";
import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import type { User } from "../generated/prisma";
import { COOKIE_NAME } from "@shared/const";
import * as db from "./db";
import { ENV } from "./_core/env";

const SESSION_ISSUER = "logistics-control";
const SESSION_AUDIENCE = "logistics-control";

function getSessionKey(): Uint8Array {
  const secret = ENV.jwtSecret;
  if (secret.length < 32) {
    throw new Error("JWT_SECRET debe tener al menos 32 caracteres");
  }
  return new TextEncoder().encode(secret);
}

export function getSessionMaxAgeMs(): number {
  return ENV.sessionTtlHours * 60 * 60 * 1000;
}

export async function signSessionCookie(payload: { openId: string }): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setSubject(payload.openId)
    .setIssuedAt(now)
    .setExpirationTime(now + ENV.sessionTtlHours * 60 * 60)
    .sign(getSessionKey());
}

export async function authenticateRequest(req: Request): Promise<User | null> {
  const cookies = parseCookieHeader(req.headers.cookie ?? "");
  let token = cookies[COOKIE_NAME];
  if (!token && req.headers.authorization?.startsWith("Bearer ")) {
    token = req.headers.authorization.slice("Bearer ".length);
  }
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSessionKey(), {
      algorithms: ["HS256"],
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
    });
    const subject = payload.sub;
    if (typeof subject !== "string" || subject.length === 0) return null;

    const user = await db.getUserByOpenId(subject);
    if (!user || !user.isActive) return null;
    return user as User;
  } catch {
    return null;
  }
}
