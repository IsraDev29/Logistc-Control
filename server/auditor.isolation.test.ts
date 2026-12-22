import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  calculateHinoTrip,
  DELIVERY_GROUP_PRESETS,
  HINO_DESTINATION_PRESETS,
  lookupDeliveryGroupPreset,
  lookupHinoDestinationPreset,
} from "@shared/formulas";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";

// Force in-memory fallback so isolation tests run deterministically without network/DB.
vi.stubEnv("DATABASE_URL", "");
vi.stubEnv("AI_API_KEY", "");
vi.stubEnv("GEMINI_API_KEY", "");
vi.stubEnv("OPENAI_API_KEY", "");
vi.stubEnv("ANTHROPIC_API_KEY", "");

type UserCtx = NonNullable<TrpcContext["user"]>;

function makeUser(overrides: Partial<UserCtx>): UserCtx {
  return {
    id: 1,
    openId: "test-user",
    name: "Test User",
    employeeCode: "TEST-001",
    email: null,
    emailVerified: false,
    googleSub: null,
    loginMethod: "credentials",
    teamRole: null,
    role: "auditor",
    center: "MANAGUA",
    jobTitle: "Auditor Operativo",
    shift: "DIURNO",
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
    ...overrides,
  };
}

function callerFor(user: UserCtx) {
  return appRouter.createCaller({
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  });
}

const admin = makeUser({ id: 100, openId: "cred:ADM-TEST", name: "Admin Test", employeeCode: "ADM-TEST", role: "admin" });
const auditorA = makeUser({ id: 201, openId: "cred:AUD-A", name: "Auditor A", employeeCode: "AUD-A", role: "auditor" });
const auditorB = makeUser({ id: 202, openId: "cred:AUD-B", name: "Auditor B", employeeCode: "AUD-B", role: "auditor" });
const employee = makeUser({
  id: 301,
  openId: "cred:1006440",
  name: "ERVIN ANTONIO PEREZ",
  employeeCode: "1006440",
  role: "user",
  center: "ALMACEN",
  jobTitle: "Auxiliar de Reparto",
});

describe("auditor data isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("isolates attendance records between auditors while allowing admin and target employee", async () => {
    const uniqueDate = "2026-11-10";
    const syncId = `sync-iso-${Date.now()}`;
    const created = await callerFor(auditorA).attendance.capture({
      employeeId: 1, // 1006440 / ALMACEN
      date: uniqueDate,
      entryTime: "06:00",
      exitTime: "18:00",
      observations: "Captura exclusiva Auditor A",
      clientSyncId: syncId,
    });

    const id = created.record.id;
    expect(created.record.createdByUserId).toBe(auditorA.id);

    const aList = await callerFor(auditorA).attendance.list({ fromDate: uniqueDate, toDate: uniqueDate });
    const bList = await callerFor(auditorB).attendance.list({ fromDate: uniqueDate, toDate: uniqueDate });
    const adminList = await callerFor(admin).attendance.list({ fromDate: uniqueDate, toDate: uniqueDate });
    const empList = await callerFor(employee).attendance.list({ fromDate: uniqueDate, toDate: uniqueDate });

    expect(aList.some((r) => r.id === id)).toBe(true);
    expect(bList.some((r) => r.id === id)).toBe(false);
    expect(adminList.some((r) => r.id === id)).toBe(true);
    expect(empList.some((r) => r.id === id)).toBe(true);

    // Auditor B cannot edit, delete, or spoof clientSyncId of Auditor A's record
    await expect(
      callerFor(auditorB).attendance.updateCapture({
        id,
        employeeId: 1,
        date: uniqueDate,
        entryTime: "07:00",
        exitTime: "16:00",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(callerFor(auditorB).attendance.deleteCapture({ id })).rejects.toMatchObject({ code: "FORBIDDEN" });

    const syncAttempt = await callerFor(auditorB).attendance.syncBatch([
      {
        clientSyncId: syncId,
        employeeId: 1,
        date: uniqueDate,
        entryTime: "08:00",
        exitTime: "17:00",
      },
    ]);
    expect(syncAttempt[0]?.status).toBe("conflict");

    // Admin can delete/clean up
    await expect(callerFor(admin).attendance.deleteCapture({ id })).resolves.toEqual({ success: true });
  });

  it("isolates Hino-Flete trips between auditors while allowing admin", async () => {
    const uniqueDate = "2026-11-11";
    const created = await callerFor(auditorA).hino.create({
      date: uniqueDate,
      unitType: "Hino",
      destination: "Destino Exclusivo A",
      km: 120,
      management: "Cross Docking",
      carrierName: "Carrier A",
      projectedLiters: 40,
      executedLiters: null,
      projectedFreightCost: 4500,
      executedFreightCost: 0,
      status: "EJECUTADO",
    });

    const id = created.id;
    const aList = await callerFor(auditorA).hino.list({ fromDate: uniqueDate, toDate: uniqueDate });
    const bList = await callerFor(auditorB).hino.list({ fromDate: uniqueDate, toDate: uniqueDate });
    const adminList = await callerFor(admin).hino.list({ fromDate: uniqueDate, toDate: uniqueDate });

    expect(aList.some((r) => r.id === id)).toBe(true);
    expect(bList.some((r) => r.id === id)).toBe(false);
    expect(adminList.some((r) => r.id === id)).toBe(true);

    // Auditor A can update their own Hino-Flete trip to fix a typing error
    const updated = await callerFor(auditorA).hino.update({
      id,
      date: uniqueDate,
      unitType: "Hino",
      destination: "Cross Jinotega",
      km: 132,
      management: "Norte Cross Docking",
      carrierName: "Rotador (DISMANA)",
      projectedLiters: 50,
      executedLiters: null,
      projectedFreightCost: 5000,
      executedFreightCost: 0,
      invoiceNumber: "N/A",
      status: "EJECUTADO",
      observations: "Corrección de digitación",
    });
    expect(updated.destination).toBe("Cross Jinotega");
    expect(updated.km).toBe(132);
    expect(updated.savings).toBeCloseTo(3615.32, 2);

    await expect(
      callerFor(auditorB).hino.update({
        id,
        date: uniqueDate,
        unitType: "Hino",
        destination: "Hijacked",
        km: 10,
        management: "Cross Docking",
        carrierName: "Carrier B",
        projectedLiters: 10,
        executedLiters: null,
        projectedFreightCost: 100,
        executedFreightCost: 0,
        status: "EJECUTADO",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(callerFor(auditorB).hino.delete({ id })).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(callerFor(auditorA).hino.delete({ id })).resolves.toEqual({ success: true });
    const afterDelete = await callerFor(auditorA).hino.list({ fromDate: uniqueDate, toDate: uniqueDate });
    expect(afterDelete.some((r) => r.id === id)).toBe(false);
  });

  it("matches all 38 Excel Hino-Flete destination presets and computes Excel-equivalent totals", () => {
    expect(HINO_DESTINATION_PRESETS).toHaveLength(38);
    expect(lookupHinoDestinationPreset("  leon  ")).toEqual({
      destination: "León",
      km: 168,
      projectedFreightCost: 4500,
      projectedLiters: 60,
    });
    expect(lookupHinoDestinationPreset("ESTELI   FURGON")).toEqual({
      destination: "Esteli Furgon",
      km: 296,
      projectedFreightCost: 10000,
      projectedLiters: 132,
    });
    expect(lookupHinoDestinationPreset("Destino inexistente")).toBeUndefined();

    const preset = lookupHinoDestinationPreset("Cross Jinotega")!;
    const computed = calculateHinoTrip({
      date: "2026-01-02",
      unitType: "Hino",
      km: preset.km,
      management: "Norte Cross Docking",
      projectedLiters: preset.projectedLiters,
      executedLiters: null,
      projectedFreightCost: preset.projectedFreightCost,
      executedFreightCost: 0,
    });
    expect(computed.cpk).toBeCloseTo(2088.768, 3);
    expect(computed.gallons).toBeCloseTo(8.8, 3);
    expect(computed.liters).toBeCloseTo(33.3115, 3);
    expect(computed.projectedFuelCost).toBeCloseTo(2109.5, 2);
    expect(computed.executedFuelCost).toBeCloseTo(1405.41, 2);
    expect(computed.totalProjected).toBeCloseTo(7109.5, 2);
    expect(computed.totalExecuted).toBeCloseTo(1405.41, 2);
    expect(computed.savings).toBeCloseTo(3615.32, 2);
    expect(computed.account).toBe("61100010");
    expect(computed.cd).toBe("ESTELI");
    expect(computed.month).toBe("ENERO");
  });

  it("matches canonical delivery group presets consistently across DISMANA and ESTELI", () => {
    expect(DELIVERY_GROUP_PRESETS).toHaveLength(17);
    expect(lookupDeliveryGroupPreset("  jimy  ")).toMatchObject({
      cd: "DISMANA",
      deliveryGroup: "Jimy",
      hhRoute: "MANMR12",
      truckType: "HINO",
      capacity: 350000,
      driverCount: 1,
      assistantCount: 2,
      channel: "MAYOREO",
      presaleCode: "MANMP02",
    });
    expect(lookupDeliveryGroupPreset("tercero", "DISMANA")).toMatchObject({
      cd: "DISMANA",
      deliveryGroup: "Tercero",
      channel: "MODERNO",
      presaleCode: "CENTRALIZADO",
    });
    expect(lookupDeliveryGroupPreset("tercero", "ESTELI")).toMatchObject({
      cd: "ESTELI",
      deliveryGroup: "Tercero",
      channel: "OPERADORES",
      presaleCode: "OI",
    });
    expect(lookupDeliveryGroupPreset("walter g")).toMatchObject({
      cd: "DISMANA",
      deliveryGroup: "Walter G",
      hhRoute: "MANMR09",
    });
    expect(lookupDeliveryGroupPreset("luis l")).toMatchObject({
      cd: "ESTELI",
      deliveryGroup: "Luis L",
      hhRoute: "ESTSR01",
    });
    expect(lookupDeliveryGroupPreset("desconocido")).toBeUndefined();
  });

  it("isolates delivery effectiveness routes, KPIs, dashboard, reports, audit logs, and AI context", async () => {
    const uniqueDate = "2026-11-12";
    const route = await callerFor(auditorA).delivery.create({
      date: uniqueDate,
      cd: "DISMANA",
      deliveryGroup: "Grupo A",
      driverCount: 1,
      assistantCount: 2,
      truckType: "HINO",
      hhRoute: "ISO-A",
      channel: "CANAL_EXCLUSIVO_A",
      invoicedPresale: 100000,
      presaleCode: "PA-01",
      destination: "Ruta Exclusiva A",
      clientsCount: 5,
      routeStart: "06:00",
      routeEnd: "15:00",
      km: 50,
      returnAmount: 1000,
      returnReasonCode: "CO02",
      returnConcept: "Cliente Reduce Pedido",
      returnArea: "Comercial",
      completeDeliveries: 5,
    });

    const aRoutes = await callerFor(auditorA).delivery.list({ fromDate: uniqueDate, toDate: uniqueDate });
    const bRoutes = await callerFor(auditorB).delivery.list({ fromDate: uniqueDate, toDate: uniqueDate });
    const adminRoutes = await callerFor(admin).delivery.list({ fromDate: uniqueDate, toDate: uniqueDate });

    expect(aRoutes.some((r) => r.id === route.id)).toBe(true);
    expect(bRoutes.some((r) => r.id === route.id)).toBe(false);
    expect(adminRoutes.some((r) => r.id === route.id)).toBe(true);

    // Channel KPIs scoped
    const aKpis = await callerFor(auditorA).delivery.kpisByChannel();
    const bKpis = await callerFor(auditorB).delivery.kpisByChannel();
    const adminKpis = await callerFor(admin).delivery.kpisByChannel();
    expect(aKpis.some((k) => k.channel === "CANAL_EXCLUSIVO_A")).toBe(true);
    expect(bKpis.some((k) => k.channel === "CANAL_EXCLUSIVO_A")).toBe(false);
    expect(adminKpis.some((k) => k.channel === "CANAL_EXCLUSIVO_A")).toBe(true);

    // Dashboard summary scoped
    const aSummary = await callerFor(auditorA).dashboard.summary();
    const bSummary = await callerFor(auditorB).dashboard.summary();
    const adminSummary = await callerFor(admin).dashboard.summary();
    expect(aSummary.delivery.routesCount).toBe(1);
    expect(bSummary.delivery.routesCount).toBe(0);
    expect(adminSummary.delivery.routesCount).toBeGreaterThan(1);

    // Audit logs scoped
    const bLogs = await callerFor(auditorB).audit.list();
    expect(bLogs.some((l) => l.userId === auditorA.id)).toBe(false);

    // Reports scoped (and plans empty for auditor)
    const bReport = await callerFor(auditorB).reports.generate({
      modules: ["attendance", "hino", "delivery", "plans", "audit"],
      fromDate: uniqueDate,
      toDate: uniqueDate,
    });
    expect(bReport.delivery).toEqual([]);
    expect(bReport.plans).toEqual([]);
    expect(bReport.audit).toEqual([]);

    const adminReport = await callerFor(admin).reports.generate({
      modules: ["delivery"],
      fromDate: uniqueDate,
      toDate: uniqueDate,
    });
    expect((adminReport.delivery as Array<{ id: number }>).some((r) => r.id === route.id)).toBe(true);

    // Cross-auditor mutations blocked
    await expect(callerFor(auditorB).delivery.delete({ id: route.id })).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Clean up as admin
    await expect(callerFor(admin).delivery.delete({ id: route.id })).resolves.toEqual({ success: true });
  });

  it("allows empty or null routeStart/routeEnd when creating or updating delivery date, while rejecting invalid times", async () => {
    const base = {
      date: "2026-11-18",
      cd: "ESTELI",
      deliveryGroup: "Tercero",
      driverCount: 0,
      assistantCount: 0,
      truckType: "FLETE",
      hhRoute: "N/C",
      channel: "OPERADORES",
      invoicedPresale: 120000,
      presaleCode: "OI",
      destination: "Ruta sin hora",
      clientsCount: 2,
      km: 0,
      externalFreightCost: 3000,
      returnAmount: 0,
      returnReasonCode: "OK",
      returnConcept: "Entrega Exitosa",
      returnArea: "Entregas Exitosas",
      completeDeliveries: 2,
    };

    const created = await callerFor(admin).delivery.create({
      ...base,
      routeStart: "",
      routeEnd: "",
    });
    expect(created.routeStart).toBeNull();
    expect(created.routeEnd).toBeNull();

    const updated = await callerFor(admin).delivery.update({
      ...base,
      id: created.id,
      date: "2026-11-19",
      routeStart: "",
      routeEnd: null,
    });
    expect(updated.date).toBe("2026-11-19");
    expect(updated.routeStart).toBeNull();
    expect(updated.routeEnd).toBeNull();

    await expect(
      callerFor(admin).delivery.update({
        ...base,
        id: created.id,
        date: "2026-11-20",
        routeStart: "25:99",
        routeEnd: null,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(callerFor(admin).delivery.delete({ id: created.id })).resolves.toEqual({ success: true });
  });
});
