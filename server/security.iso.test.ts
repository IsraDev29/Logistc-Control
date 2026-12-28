import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { publicAppScript } from "./_core/publicConfig";
import { getSessionCookieOptions } from "./_core/cookies";
import { resetRateLimitsForTests } from "./_core/rateLimit";
import { securityHeadersMiddleware } from "./_core/securityHeaders";
import { signSessionCookie } from "./auth";
import { appRouter } from "./routers";
import * as db from "./db";
import * as googleOAuth from "./googleOAuth";
import { calculateAttendance, calculateDeliveryRoute, safeDivide } from "../shared/formulas";

vi.stubEnv("DATABASE_URL", "");
vi.stubEnv("JWT_SECRET", "a-very-strong-test-secret-key-at-least-32-chars!!");
vi.stubEnv("AI_RATE_LIMIT_PER_MIN", "2");
vi.stubEnv("GEMINI_API_KEY", "");
vi.stubEnv("OPENAI_API_KEY", "");
vi.stubEnv("ANTHROPIC_API_KEY", "");

type UserCtx = NonNullable<TrpcContext["user"]>;

function makeUser(overrides: Partial<UserCtx>): UserCtx {
  return {
    id: 1,
    openId: "cred:TEST",
    name: "Test User",
    employeeCode: "SECRET-CODE-999",
    email: "private@example.com",
    emailVerified: true,
    googleSub: "google-sub-secret-123",
    loginMethod: "google",
    teamRole: "member",
    role: "user",
    center: "MANAGUA",
    jobTitle: "Auxiliar de Reparto",
    shift: "DIURNO",
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
    ...overrides,
  };
}

function makeCaller(user: UserCtx | null, ip = "198.51.100.10") {
  const cookies: Array<{ name: string; value: string; options: Record<string, unknown> }> = [];
  const caller = appRouter.createCaller({
    user,
    req: {
      protocol: "https",
      ip,
      headers: { "x-forwarded-for": ip },
      socket: { remoteAddress: ip },
    } as unknown as TrpcContext["req"],
    res: {
      cookie: (name: string, value: string, options: Record<string, unknown>) => {
        cookies.push({ name, value, options });
      },
      clearCookie: () => undefined,
    } as unknown as TrpcContext["res"],
  });
  return { caller, cookies };
}

const anon = () => makeCaller(null, "203.0.113.10").caller;
const employee = makeUser({ id: 301, openId: "cred:EMP", role: "user", employeeCode: "1006440", center: "ALMACEN" });
const auditor = makeUser({ id: 201, openId: "cred:AUD", role: "auditor", employeeCode: "AUD-201" });

describe("ISO 27001/27002 security & data integrity audit tests", () => {
  beforeEach(() => {
    resetRateLimitsForTests();
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("JWT_SECRET", "a-very-strong-test-secret-key-at-least-32-chars!!");
    vi.stubEnv("AI_RATE_LIMIT_PER_MIN", "2");
  });

  it("A.5.15/A.8.3: denies unauthenticated access to all operational and admin endpoints", async () => {
    const c = anon();
    await expect(c.dashboard.summary()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(c.dashboard.trends()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(c.attendance.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(c.attendance.employees()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(c.hino.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(c.delivery.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(c.delivery.kpisByChannel()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(c.audit.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      c.reports.generate({ modules: ["attendance"], fromDate: "2026-12-01", toDate: "2026-12-02" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(c.ai.chat({ question: "resumen" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(c.deliveryPlans.forAdmin({ center: "MANAGUA", date: "2026-12-20" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("A.5.15/A.8.2: enforces least privilege for employee and auditor roles", async () => {
    const empCaller = makeCaller(employee).caller;
    await expect(empCaller.hino.list()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(empCaller.delivery.list()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(empCaller.audit.list()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(empCaller.ai.chat({ question: "hola" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(empCaller.attendance.employees()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(empCaller.dashboard.trends()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(empCaller.parameters.update({ key: "precio_litro", value: 1 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(empCaller.catalogs.create({ category: "unit", code: "X", name: "X" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(empCaller.catalogs.update({ id: 1, category: "unit", code: "X", name: "X" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(empCaller.catalogs.delete({ id: 1 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      empCaller.attendance.createEmployee({
        code: "999",
        name: "Fake",
        center: "MANAGUA",
        jobTitle: "Test",
        shift: "DIURNO",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      empCaller.attendance.updateEmployee({
        id: 1,
        code: "999",
        name: "Fake",
        center: "MANAGUA",
        jobTitle: "Test",
        shift: "DIURNO",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(empCaller.attendance.deleteEmployee({ id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(empCaller.attendance.reactivateEmployee({ id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });

    const audCaller = makeCaller(auditor).caller;
    await expect(audCaller.parameters.update({ key: "precio_litro", value: 1 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      audCaller.parameters.create({ key: "hack", name: "Hack", value: 1, unit: "x", scope: "All" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    // Auditors are authorized to manage catalogs and personnel (fails on DB precondition in memory mode, never FORBIDDEN).
    await expect(audCaller.catalogs.create({ category: "unit", code: "X", name: "X" })).rejects.toThrow(/NeonDB/);
    await expect(
      audCaller.catalogs.update({ id: 1, category: "unit", code: "X", name: "X" })
    ).rejects.toThrow(/NeonDB/);
    await expect(audCaller.catalogs.delete({ id: 1 })).rejects.toThrow(/NeonDB/);
    await expect(
      audCaller.attendance.createEmployee({
        code: "999",
        name: "Nuevo Colaborador",
        center: "MANAGUA",
        jobTitle: "Auxiliar de Reparto",
        shift: "DIURNO",
      })
    ).rejects.toThrow(/NeonDB/);
    await expect(
      audCaller.attendance.updateEmployee({
        id: 1,
        code: "999",
        name: "Colaborador Editado",
        center: "ESTELI",
        jobTitle: "Auxiliar de Reparto",
        shift: "NOCTURNO",
      })
    ).rejects.toThrow(/NeonDB/);
    await expect(audCaller.attendance.deleteEmployee({ id: 1 })).rejects.toThrow(/NeonDB/);
    await expect(audCaller.attendance.reactivateEmployee({ id: 1 })).rejects.toThrow(/NeonDB/);
    await expect(audCaller.deliveryPlans.forAdmin({ center: "MANAGUA", date: "2026-12-20" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("A.8.12: minimizes auth.me and auth.login payloads and never exposes secrets in public config", async () => {
    const { caller } = makeCaller(employee);
    const me = await caller.auth.me();
    expect(me).toBeTruthy();
    expect(me).not.toHaveProperty("googleSub");
    expect(me).not.toHaveProperty("email");
    expect(me).not.toHaveProperty("employeeCode");
    expect(me).not.toHaveProperty("loginMethod");
    expect(me).not.toHaveProperty("teamRole");
    expect(me).not.toHaveProperty("isActive");

    const loginRes = await makeCaller(null, "203.0.113.50").caller.auth.login({
      name: "Admin Sistema",
      employeeCode: "ADM-001",
    });
    expect(loginRes.user).not.toHaveProperty("employeeCode");
    expect(loginRes.user).not.toHaveProperty("googleSub");
    expect(loginRes.user).not.toHaveProperty("email");

    const script = publicAppScript({
      DATABASE_URL: "postgres://secret-db-password",
      JWT_SECRET: "secret-jwt-value",
      GEMINI_API_KEY: "secret-gemini-key",
      BREVO_API_KEY: "secret-brevo-key",
      ADMIN_SIGNUP_CODE: "secret-admin-invite",
      AUDITOR_SIGNUP_CODE: "secret-auditor-invite",
      GOOGLE_CLIENT_ID: "public-client-id<script>",
    });
    expect(script).not.toContain("secret-db-password");
    expect(script).not.toContain("secret-jwt-value");
    expect(script).not.toContain("secret-gemini-key");
    expect(script).not.toContain("secret-brevo-key");
    expect(script).not.toContain("secret-admin-invite");
    expect(script).not.toContain("secret-auditor-invite");
    expect(script).not.toContain("<script>");
  });

  it("A.8.5/A.8.6: enforces rate limiting on login and AI chat", async () => {
    const loginCaller = makeCaller(null, "203.0.113.77").caller;
    for (let i = 0; i < 8; i++) {
      await expect(loginCaller.auth.login({ name: "Admin Sistema", employeeCode: "WRONG" })).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    }
    await expect(loginCaller.auth.login({ name: "Admin Sistema", employeeCode: "WRONG" })).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });

    const aiCaller = makeCaller(auditor).caller;
    await aiCaller.ai.chat({ question: "resumen 1" });
    await aiCaller.ai.chat({ question: "resumen 2" });
    await expect(aiCaller.ai.chat({ question: "resumen 3" })).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("A.8.24: fails closed on weak JWT_SECRET, enforces secure cookies, and disables memory fallback in production", async () => {
    vi.stubEnv("JWT_SECRET", "short");
    await expect(signSessionCookie({ openId: "cred:TEST" })).rejects.toThrow("32");

    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("FRONTEND_ORIGIN", "https://sigol.example");
    expect(getSessionCookieOptions({} as never)).toMatchObject({
      httpOnly: true,
      sameSite: "none",
      secure: true,
      path: "/",
    });

    // Must NOT allow hardcoded demo accounts (ADM-001 / AUD-001) in production without DB!
    await expect(db.authenticateByNameAndCode("Admin Sistema", "ADM-001")).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
    await expect(db.getUserByOpenId("cred:ADM-001")).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
  });

  it("A.8.9: sets hardened HTTP security headers and disables API caching", () => {
    vi.stubEnv("NODE_ENV", "production");
    const headers: Record<string, string> = {};
    const res = {
      setHeader: (k: string, v: string) => {
        headers[k.toLowerCase()] = v;
      },
    };
    const next = vi.fn();
    securityHeadersMiddleware({ path: "/api/trpc/auth.me" } as never, res as never, next);

    expect(next).toHaveBeenCalledOnce();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
    expect(headers["strict-transport-security"]).toContain("max-age=");
    expect(headers["cache-control"]).toContain("no-store");
  });

  it("A.8.28: rejects malformed inputs and preserves mathematical data integrity", async () => {
    const c = makeCaller(auditor).caller;

    // Invalid time & exitDate range
    await expect(
      c.attendance.capture({ employeeId: 1, date: "2026-12-20", entryTime: "25:99", exitTime: "18:00" })
    ).rejects.toThrow();
    await expect(
      c.attendance.capture({ employeeId: 1, date: "2026-12-20", exitDate: "2026-12-19", entryTime: "06:00", exitTime: "18:00" })
    ).rejects.toThrow();
    await expect(
      c.attendance.capture({ employeeId: 1, date: "2026-12-20", exitDate: "2026-12-23", entryTime: "06:00", exitTime: "18:00" })
    ).rejects.toThrow();

    // Delivery business invariants
    await expect(
      c.delivery.create({
        date: "2026-12-20",
        cd: "DISMANA",
        deliveryGroup: "G1",
        driverCount: 1,
        assistantCount: 2,
        truckType: "HINO",
        hhRoute: "HH1",
        channel: "MAYOREO",
        invoicedPresale: 10000,
        presaleCode: "P1",
        destination: "D1",
        clientsCount: 5,
        km: 10,
        returnAmount: 100,
        returnReasonCode: "OK",
        returnConcept: "OK",
        returnArea: "OK",
        completeDeliveries: 6, // > clientsCount
      })
    ).rejects.toThrow();

    await expect(
      c.delivery.create({
        date: "2026-12-20",
        cd: "DISMANA",
        deliveryGroup: "G1",
        driverCount: 1,
        assistantCount: 2,
        truckType: "HINO",
        hhRoute: "HH1",
        channel: "MAYOREO",
        invoicedPresale: 1000,
        presaleCode: "P1",
        destination: "D1",
        clientsCount: 5,
        km: 10,
        returnAmount: 2000, // > invoicedPresale
        returnReasonCode: "CO02",
        returnConcept: "Test",
        returnArea: "Comercial",
        completeDeliveries: 5,
      })
    ).rejects.toThrow();

    // AI history bounds
    await expect(
      c.ai.chat({
        question: "hola",
        history: Array.from({ length: 13 }, () => ({ role: "user" as const, content: "x" })),
      })
    ).rejects.toThrow();

    // Formula invariants: no div/0, no negative OT, FLETE CPK = 0
    expect(safeDivide(100, 0)).toBeNull();
    expect(safeDivide(Number.NaN, 10)).toBeNull();
    const att = calculateAttendance({ entryTime: "06:00", exitTime: "10:00" });
    expect(att.overtimeMinutes).toBe(0);
    expect(att.breakfastAllowance).toBe(true);
    expect(att.dinnerAllowance).toBe(false);
    const flete = calculateDeliveryRoute({
      date: "2026-12-20",
      driverCount: 0,
      assistantCount: 0,
      truckType: "FLETE",
      invoicedPresale: 50000,
      clientsCount: 0,
      km: 100,
      externalFreightCost: 3000,
      returnAmount: 0,
      completeDeliveries: 0,
    });
    expect(flete.cpkFreightCost).toBe(3000);
    expect(flete.otif).toBeNull();
    expect(flete.costPerDelivery).toBeNull();
  });

  it("A.5.15/A.8.5: protects admin and auditor Google signup with invite codes and employee code confirmation", async () => {
    const fakeCred = "x".repeat(40);
    const createdUsers: Array<Record<string, unknown>> = [];
    const fakeClient = {
      employee: { findUnique: vi.fn().mockResolvedValue(null) },
      user: {
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { id: 900 + createdUsers.length, ...data };
          createdUsers.push(row);
          return row;
        }),
        update: vi.fn(),
      },
    };
    const oauthSpy = vi.spyOn(googleOAuth, "verifyGoogleIdToken").mockResolvedValue({
      email: "nuevo.auditor@example.com",
      googleSub: "google-sub-new-auditor-001",
      name: "Carlos Auditor",
    });
    const dbSpy = vi.spyOn(db, "getDb").mockResolvedValue(fakeClient as unknown as Awaited<ReturnType<typeof db.getDb>>);

    try {
      const c = anon();

      // Fails closed when invite code env var is missing
      vi.stubEnv("ADMIN_SIGNUP_CODE", "");
      vi.stubEnv("AUDITOR_SIGNUP_CODE", "");
      await expect(
        c.auth.signupWithGoogle({
          role: "auditor",
          employeeCode: "AUD-NEW-99",
          confirmEmployeeCode: "AUD-NEW-99",
          inviteCode: "anything",
          credential: fakeCred,
        })
      ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });

      vi.stubEnv("ADMIN_SIGNUP_CODE", "ADM-SECRET-2026");
      vi.stubEnv("AUDITOR_SIGNUP_CODE", "AUD-SECRET-2026");

      // Rejects mismatched employee code confirmation
      await expect(
        c.auth.signupWithGoogle({
          role: "auditor",
          employeeCode: "AUD-NEW-99",
          confirmEmployeeCode: "AUD-OTHER",
          inviteCode: "AUD-SECRET-2026",
          credential: fakeCred,
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });

      // Rejects wrong invite code (even if it matches the other role)
      await expect(
        c.auth.signupWithGoogle({
          role: "admin",
          employeeCode: "ADM-NEW-77",
          confirmEmployeeCode: "ADM-NEW-77",
          inviteCode: "AUD-SECRET-2026",
          credential: fakeCred,
        })
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });

      // Creates active auditor using Google name without requiring pre-existing employee code
      const resAuditor = await c.auth.signupWithGoogle({
        role: "auditor",
        employeeCode: "AUD-NEW-99",
        confirmEmployeeCode: "AUD-NEW-99",
        inviteCode: "AUD-SECRET-2026",
        credential: fakeCred,
      });
      expect(resAuditor.success).toBe(true);
      expect(resAuditor.user.role).toBe("auditor");
      expect(resAuditor.user.name).toBe("Carlos Auditor");
      expect(resAuditor.user).not.toHaveProperty("employeeCode");
      expect(createdUsers[0]).toMatchObject({
        employeeCode: "AUD-NEW-99",
        role: "auditor",
        isActive: true,
        name: "Carlos Auditor",
      });
      expect(fakeClient.user.findFirst).not.toHaveBeenCalled();

      // Creates active admin using optional custom name override
      oauthSpy.mockResolvedValueOnce({
        email: "nueva.admin@example.com",
        googleSub: "google-sub-new-admin-002",
        name: "Google Name",
      });
      const resAdmin = await c.auth.signupWithGoogle({
        role: "admin",
        employeeCode: "ADM-NEW-77",
        confirmEmployeeCode: "ADM-NEW-77",
        name: "Ana Administradora",
        inviteCode: "ADM-SECRET-2026",
        credential: fakeCred,
      });
      expect(resAdmin.success).toBe(true);
      expect(resAdmin.user.role).toBe("admin");
      expect(resAdmin.user.name).toBe("Ana Administradora");
      expect(createdUsers[1]).toMatchObject({
        employeeCode: "ADM-NEW-77",
        role: "admin",
        isActive: true,
        name: "Ana Administradora",
      });

      // Rejects duplicate Google account
      fakeClient.user.findUnique.mockResolvedValueOnce({ id: 900 });
      await expect(
        c.auth.signupWithGoogle({
          role: "auditor",
          employeeCode: "AUD-NEW-100",
          confirmEmployeeCode: "AUD-NEW-100",
          inviteCode: "AUD-SECRET-2026",
          credential: fakeCred,
        })
      ).rejects.toMatchObject({ code: "CONFLICT" });
    } finally {
      oauthSpy.mockRestore();
      dbSpy.mockRestore();
    }
  });
});
