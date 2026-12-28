import { describe, expect, it } from "vitest";
import { isAllowedOrigin, parseAllowedOrigins } from "./_core/cors";
import { getSessionCookieOptions } from "./_core/cookies";

describe("split frontend/backend origins", () => {
  it("parses only the configured frontend origins", () => {
    expect(parseAllowedOrigins("https://sigol.example, https://preview.example/")).toEqual([
      "https://sigol.example",
      "https://preview.example",
    ]);
    expect(isAllowedOrigin("https://sigol.example", ["https://sigol.example"])).toBe(true);
    expect(isAllowedOrigin("https://otro.example", ["https://sigol.example"])).toBe(false);
  });

  it("uses SameSite=None for a production split with FRONTEND_ORIGIN", () => {
    const previousEnv = process.env.NODE_ENV;
    const previousOrigin = process.env.FRONTEND_ORIGIN;
    const previousSameSite = process.env.COOKIE_SAMESITE;
    process.env.NODE_ENV = "production";
    process.env.FRONTEND_ORIGIN = "https://sigol.example";
    delete process.env.COOKIE_SAMESITE;
    try {
      expect(getSessionCookieOptions({} as never)).toMatchObject({
        httpOnly: true,
        sameSite: "none",
        secure: true,
      });
    } finally {
      process.env.NODE_ENV = previousEnv;
      if (previousOrigin === undefined) delete process.env.FRONTEND_ORIGIN;
      else process.env.FRONTEND_ORIGIN = previousOrigin;
      if (previousSameSite === undefined) delete process.env.COOKIE_SAMESITE;
      else process.env.COOKIE_SAMESITE = previousSameSite;
    }
  });
});
