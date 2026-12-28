import { createHash, timingSafeEqual } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { Prisma, PrismaClient, type CatalogCategory } from "../generated/prisma";
import { PrismaNeonHTTP } from "@prisma/adapter-neon";
import { PrismaPg } from "@prisma/adapter-pg";
import { ENV } from "./_core/env";
import {
  calculateAttendance,
  calculateDeliveryRoute,
  calculateHinoTrip,
  DEFAULT_FORMULA_PARAMS,
  TRUCK_CAPACITIES,
  safeDivide,
  type FormulaParams,
} from "../shared/formulas";

type InsertUser = {
  openId: string;
  name?: string | null;
  employeeCode?: string | null;
  email?: string | null;
  loginMethod?: string | null;
  teamRole?: string | null;
  role?: "admin" | "auditor" | "user";
  center?: "ALMACEN" | "MANAGUA" | "ESTELI";
  jobTitle?: string | null;
  shift?: "DIURNO" | "NOCTURNO";
  isActive?: boolean;
  lastSignedIn?: Date;
};

function isConfiguredPostgresUrl(url: string | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes("<USER>") || trimmed.includes("<PASSWORD>") || trimmed.includes("<HOST>")) {
    return false;
  }
  return trimmed.startsWith("postgres://") || trimmed.startsWith("postgresql://");
}

let _db: PrismaClient | null = null;
let _dbChecked = false;

function safeEqualSecret(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

function assertMemoryFallbackAllowed() {
  if (ENV.isProduction || isConfiguredPostgresUrl(process.env.DATABASE_URL)) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "La base de datos no está disponible. Operación rechazada por seguridad.",
    });
  }
}

export async function getDb() {
  if (_db) return _db;
  if (_dbChecked) return null;
  _dbChecked = true;

  const url = process.env.DATABASE_URL;
  if (!isConfiguredPostgresUrl(url)) {
    if (ENV.isProduction) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "DATABASE_URL no está configurada en producción.",
      });
    }
    console.warn(
      "[Database] DATABASE_URL no configurada o con placeholders (<USER>...). Ejecutando en modo de demostración local en memoria hasta configurar NeonDB en .env."
    );
    return null;
  }

  try {
    // Railway runs Node, so PostgreSQL (Neon or another host) uses the pg adapter.
    // Neon HTTP remains available when DATABASE_URL is a Neon host and PRISMA_DRIVER=neon.
    const useNeonHttp = (process.env.PRISMA_DRIVER ?? "").trim().toLowerCase() === "neon"
      || /neon\.tech/i.test(url);
    const adapter = useNeonHttp ? new PrismaNeonHTTP(url, {}) : new PrismaPg({ connectionString: url });
    const instance = new PrismaClient({ adapter, log: ["error"] });
    _db = instance;
    return instance;
  } catch (error) {
    console.error("[Database] Error conectando a PostgreSQL/NeonDB:", error);
    _db = null;
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "No se pudo conectar a la base de datos.",
    });
  }
}

export async function isDatabaseOnline(): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  try {
    await db.parameter.findFirst({ select: { id: true } });
    return true;
  } catch {
    return false;
  }
}

function assertRecordOwner(
  createdByUserId: number | null | undefined,
  actorRole: string | undefined,
  actorUserId: number | undefined,
  entityLabel: string
) {
  if (actorRole === "admin") return;
  if (actorUserId === undefined || createdByUserId !== actorUserId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `No tienes permiso para acceder o modificar ${entityLabel} de otro usuario.`,
    });
  }
}

export async function getDashboardTrends(ownerUserId?: number) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Managua" }).format(new Date());
  const [year, month] = today.split("-").map(Number);
  const months = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 12 + index, 1));
    return date.toISOString().slice(0, 7);
  });
  const start = months[0] + "-01";
  const where = {
    date: { gte: start, lte: today },
    ...(ownerUserId !== undefined ? { createdByUserId: ownerUserId } : {}),
  };
  const series = months.map((key) => ({ month: key, routes: 0, complete: 0, presale: 0, returns: 0, attendance: 0, overtime: 0, trips: 0, savings: 0 }));
  const byMonth = new Map(series.map((row) => [row.month, row]));
  const channels = new Map<string, number>();
  const client = await getDb();
  if (!client) {
    const [attendance, hino, delivery] = await Promise.all([
      listAttendance({ fromDate: start, toDate: today, createdByUserId: ownerUserId, take: 10000 }),
      listHinoTrips({ fromDate: start, toDate: today, createdByUserId: ownerUserId, take: 10000 }),
      listDeliveryRoutes({ fromDate: start, toDate: today, createdByUserId: ownerUserId, take: 10000 }),
    ]);
    for (const row of attendance) {
      const target = byMonth.get(row.date.slice(0, 7));
      if (target) { target.attendance++; target.overtime += row.overtimeMinutes ?? 0; }
    }
    for (const row of hino) {
      const target = byMonth.get(row.date.slice(0, 7));
      if (target) { target.trips++; target.savings += row.savings ?? 0; }
    }
    for (const row of delivery) {
      const target = byMonth.get(row.date.slice(0, 7));
      if (target) { target.routes++; target.complete += row.completeDeliveries; target.presale += row.invoicedPresale; target.returns += row.returnAmount; }
      channels.set(row.channel || "Sin canal", (channels.get(row.channel || "Sin canal") ?? 0) + 1);
    }
    return { months: series, channels: [...channels].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count) };
  }
  const [attendance, hino, delivery] = await Promise.all([
    client.attendanceRecord.groupBy({ by: ["date"], where, _count: { _all: true }, _sum: { overtimeMinutes: true } }),
    client.hinoTrip.groupBy({ by: ["date"], where, _count: { _all: true }, _sum: { savings: true } }),
    client.deliveryRoute.groupBy({ by: ["date", "channel"], where, _count: { _all: true }, _sum: { completeDeliveries: true, invoicedPresale: true, returnAmount: true } }),
  ]);
  for (const row of attendance) {
    const target = byMonth.get(row.date.slice(0, 7));
    if (target) { target.attendance += row._count._all; target.overtime += row._sum.overtimeMinutes ?? 0; }
  }
  for (const row of hino) {
    const target = byMonth.get(row.date.slice(0, 7));
    if (target) { target.trips += row._count._all; target.savings += row._sum.savings ?? 0; }
  }
  for (const row of delivery) {
    const target = byMonth.get(row.date.slice(0, 7));
    if (target) {
      target.routes += row._count._all;
      target.complete += row._sum.completeDeliveries ?? 0;
      target.presale += row._sum.invoicedPresale ?? 0;
      target.returns += row._sum.returnAmount ?? 0;
    }
    channels.set(row.channel || "Sin canal", (channels.get(row.channel || "Sin canal") ?? 0) + row._count._all);
  }
  return { months: series, channels: [...channels].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count) };
}

export async function getDashboardAggregates(
  scope?: { employeeCode: string; center: string } | { createdByUserId: number }
) {
  const isEmployee = scope !== undefined && "employeeCode" in scope;
  const ownerUserId = scope !== undefined && "createdByUserId" in scope ? scope.createdByUserId : undefined;
  const client = await getDb();
  if (client) {
    try {
      const attendanceFilter = isEmployee
        ? Prisma.sql`"employeeCode" = ${scope.employeeCode} AND "center" = ${scope.center}::"center"`
        : ownerUserId !== undefined
          ? Prisma.sql`"createdByUserId" = ${ownerUserId}`
          : Prisma.sql`TRUE`;
      const ownerFilter = ownerUserId !== undefined
        ? Prisma.sql`"createdByUserId" = ${ownerUserId}`
        : Prisma.sql`TRUE`;
      const rows = await client.$queryRaw<Array<{
        attCount: number;
        attOvertimeMinutes: number;
        attOvertimeCost: number;
        attBreakfast: number;
        attDinner: number;
        hinoCount: number;
        hinoSavings: number;
        hinoLiters: number;
        hinoProvisions: number;
        routeCount: number;
        routePresale: number;
        routeReturns: number;
        routeClients: number;
        routeComplete: number;
        routeCost: number;
        routeKm: number;
        routeBoxes: number;
        routeMinutes: number;
        routeCapacity: number;
      }>>(Prisma.sql`
        SELECT
          att.cnt AS "attCount",
          att.ot_min AS "attOvertimeMinutes",
          att.ot_cost AS "attOvertimeCost",
          att.breakfast AS "attBreakfast",
          att.dinner AS "attDinner",
          hino.cnt AS "hinoCount",
          hino.savings AS "hinoSavings",
          hino.liters AS "hinoLiters",
          hino.provisions AS "hinoProvisions",
          dr.cnt AS "routeCount",
          dr.presale AS "routePresale",
          dr.returns AS "routeReturns",
          dr.clients AS "routeClients",
          dr.complete AS "routeComplete",
          dr.cost AS "routeCost",
          dr.km AS "routeKm",
          dr.boxes AS "routeBoxes",
          dr.minutes AS "routeMinutes",
          dr.capacity AS "routeCapacity"
        FROM (
          SELECT
            COUNT(*)::int AS cnt,
            COALESCE(SUM("overtimeMinutes"), 0)::int AS ot_min,
            COALESCE(SUM("overtimeCost"), 0)::double precision AS ot_cost,
            COUNT(*) FILTER (WHERE "breakfastAllowance" = true)::int AS breakfast,
            COUNT(*) FILTER (WHERE "dinnerAllowance" = true)::int AS dinner
          FROM "attendance_records"
          WHERE ${attendanceFilter}
        ) att
        CROSS JOIN (
          SELECT
            COUNT(*)::int AS cnt,
            COALESCE(SUM("savings"), 0)::double precision AS savings,
            COALESCE(SUM("executedLiters"), 0)::double precision AS liters,
            COUNT(*) FILTER (WHERE "status" = 'PROVISION')::int AS provisions
          FROM "hino_trips"
          WHERE ${isEmployee ? Prisma.sql`FALSE` : ownerFilter}
        ) hino
        CROSS JOIN (
          SELECT
            COUNT(*)::int AS cnt,
            COALESCE(SUM("invoicedPresale"), 0)::double precision AS presale,
            COALESCE(SUM("returnAmount"), 0)::double precision AS returns,
            COALESCE(SUM("clientsCount"), 0)::int AS clients,
            COALESCE(SUM("completeDeliveries"), 0)::int AS complete,
            COALESCE(SUM("totalRouteCost"), 0)::double precision AS cost,
            COALESCE(SUM("km"), 0)::double precision AS km,
            COALESCE(SUM("boxesDispatched"), 0)::double precision AS boxes,
            COALESCE(SUM("totalMinutes"), 0)::int AS minutes,
            COALESCE(SUM("capacity"), 0)::double precision AS capacity
          FROM "delivery_routes"
          WHERE ${isEmployee ? Prisma.sql`FALSE` : ownerFilter}
        ) dr
      `);
      const row = rows[0];
      return {
        dbOnline: true,
        attendance: {
          count: row?.attCount ?? 0,
          overtimeMinutes: row?.attOvertimeMinutes ?? 0,
          overtimeCost: row?.attOvertimeCost ?? 0,
          breakfast: row?.attBreakfast ?? 0,
          dinner: row?.attDinner ?? 0,
        },
        hino: isEmployee
          ? null
          : {
              count: row?.hinoCount ?? 0,
              savings: row?.hinoSavings ?? 0,
              liters: row?.hinoLiters ?? 0,
              provisions: row?.hinoProvisions ?? 0,
            },
        delivery: isEmployee
          ? null
          : {
              count: row?.routeCount ?? 0,
              presale: row?.routePresale ?? 0,
              returns: row?.routeReturns ?? 0,
              clients: row?.routeClients ?? 0,
              complete: row?.routeComplete ?? 0,
              cost: row?.routeCost ?? 0,
              km: row?.routeKm ?? 0,
              boxes: row?.routeBoxes ?? 0,
              minutes: row?.routeMinutes ?? 0,
              capacity: row?.routeCapacity ?? 0,
            },
      };
    } catch (err) {
      console.error("[Database] getDashboardAggregates failed:", err);
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "No se pudieron consultar los indicadores en NeonDB." });
    }
  }
  assertMemoryFallbackAllowed();
  const [attendance, hinoRows, routeRows] = await Promise.all([
    listAttendance(
      isEmployee
        ? { employeeCode: scope.employeeCode, center: scope.center, take: 10000 }
        : { createdByUserId: ownerUserId, take: 10000 }
    ),
    isEmployee ? Promise.resolve([]) : listHinoTrips({ createdByUserId: ownerUserId, take: 10000 }),
    isEmployee ? Promise.resolve([]) : listDeliveryRoutes({ createdByUserId: ownerUserId, take: 10000 }),
  ]);
  return {
    dbOnline: false,
    attendance: { count: attendance.length, overtimeMinutes: attendance.reduce((sum, row) => sum + (row.overtimeMinutes || 0), 0), overtimeCost: attendance.reduce((sum, row) => sum + (row.overtimeCost || 0), 0), breakfast: attendance.filter((row) => row.breakfastAllowance).length, dinner: attendance.filter((row) => row.dinnerAllowance).length },
    hino: isEmployee ? null : { count: hinoRows.length, savings: hinoRows.reduce((sum, row) => sum + (row.savings || 0), 0), liters: hinoRows.reduce((sum, row) => sum + (row.executedLiters || 0), 0), provisions: hinoRows.filter((row) => row.status === "PROVISION").length },
    delivery: isEmployee ? null : { count: routeRows.length, presale: routeRows.reduce((sum, row) => sum + row.invoicedPresale, 0), returns: routeRows.reduce((sum, row) => sum + row.returnAmount, 0), clients: routeRows.reduce((sum, row) => sum + row.clientsCount, 0), complete: routeRows.reduce((sum, row) => sum + row.completeDeliveries, 0), cost: routeRows.reduce((sum, row) => sum + row.totalRouteCost, 0), km: routeRows.reduce((sum, row) => sum + row.km, 0), boxes: routeRows.reduce((sum, row) => sum + (row.boxesDispatched || 0), 0), minutes: routeRows.reduce((sum, row) => sum + (row.totalMinutes || 0), 0), capacity: routeRows.reduce((sum, row) => sum + row.capacity, 0) },
  };
}

// ============================================================================
// Datos semilla y respaldo local en memoria (para desarrollo sin NeonDB listo)
// ============================================================================

export type SeedUser = {
  id: number;
  openId: string;
  name: string;
  employeeCode: string;
  email: string | null;
  loginMethod: string | null;
  teamRole: string | null;
  role: "admin" | "auditor" | "user";
  center: "ALMACEN" | "MANAGUA" | "ESTELI";
  jobTitle: string | null;
  shift: "DIURNO" | "NOCTURNO";
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  lastSignedIn: Date;
};

const now = new Date();

const memoryUsers: SeedUser[] = [
  {
    id: 1,
    openId: "cred:ADM-001",
    name: "Admin Sistema",
    employeeCode: "ADM-001",
    email: "admin@logistics.local",
    loginMethod: "credentials",
    teamRole: "admin",
    role: "admin",
    center: "MANAGUA",
    jobTitle: "Administrador General",
    shift: "DIURNO",
    isActive: true,
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  },
  {
    id: 2,
    openId: "cred:AUD-001",
    name: "María Torres",
    employeeCode: "AUD-001",
    email: "auditoria@logistics.local",
    loginMethod: "credentials",
    teamRole: "auditor",
    role: "auditor",
    center: "MANAGUA",
    jobTitle: "Auditor Operativo",
    shift: "DIURNO",
    isActive: true,
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  },
  {
    id: 3,
    openId: "cred:1006440",
    name: "ERVIN ANTONIO PEREZ",
    employeeCode: "1006440",
    email: null,
    loginMethod: "credentials",
    teamRole: "member",
    role: "user",
    center: "ALMACEN",
    jobTitle: "Auxiliar de Reparto",
    shift: "DIURNO",
    isActive: true,
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  },
  {
    id: 4,
    openId: "cred:1006080",
    name: "EDGARD ALEXANDER RUIZ AGUIRRE",
    employeeCode: "1006080",
    email: null,
    loginMethod: "credentials",
    teamRole: "member",
    role: "user",
    center: "MANAGUA",
    jobTitle: "Auxiliar de Reparto",
    shift: "DIURNO",
    isActive: true,
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  },
  {
    id: 5,
    openId: "cred:1612261-EST",
    name: "JANIER JOSUE ARCE PALMA",
    employeeCode: "1612261",
    email: null,
    loginMethod: "credentials",
    teamRole: "member",
    role: "user",
    center: "ESTELI",
    jobTitle: "Auxiliar de Reparto",
    shift: "DIURNO",
    isActive: true,
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  },
];

const memoryEmployees = [
  { id: 1, code: "1006440", name: "ERVIN ANTONIO PEREZ", jobTitle: "Auxiliar de Reparto", shift: "DIURNO" as const, center: "ALMACEN" as const, isActive: true, createdAt: now },
  { id: 2, code: "1000519", name: "MARVIN JAVIER ALEGRIA FRANKLIN", jobTitle: "Auxiliar de Reparto", shift: "DIURNO" as const, center: "ALMACEN" as const, isActive: true, createdAt: now },
  { id: 3, code: "1006080", name: "EDGARD ALEXANDER RUIZ AGUIRRE", jobTitle: "Auxiliar de Reparto", shift: "DIURNO" as const, center: "MANAGUA" as const, isActive: true, createdAt: now },
  { id: 4, code: "1006109", name: "VICTOR MANUEL HERNANDEZ RAMIREZ", jobTitle: "Auxiliar de Reparto", shift: "DIURNO" as const, center: "MANAGUA" as const, isActive: true, createdAt: now },
  { id: 5, code: "1612261", name: "JANIER JOSUE ARCE PALMA", jobTitle: "Auxiliar de Reparto", shift: "DIURNO" as const, center: "ESTELI" as const, isActive: true, createdAt: now },
  { id: 6, code: "1006529", name: "FRANCISCO ISRAEL RAMIREZ AREVALO", jobTitle: "Auxiliar de Reparto", shift: "DIURNO" as const, center: "ESTELI" as const, isActive: true, createdAt: now },
  { id: 7, code: "1006206", name: "LUIS ALBERTO MARTINEZ VILLALOBOS", jobTitle: "Auxiliar de Almacén", shift: "NOCTURNO" as const, center: "ALMACEN" as const, isActive: true, createdAt: now },
];

type DeliveryPlanDraft = {
  date: string;
  center: "MANAGUA" | "ESTELI";
  rotators: string[];
  vacationCoverage: string[];
  assignments: Array<{
    channel: string;
    presaleCode: string;
    handheldCode: string;
    driverName: string;
    assistants: string[];
    clientCount: number;
    amount: number;
    destination: string;
  }>;
};
type MemoryDeliveryPlan = Omit<DeliveryPlanDraft, "assignments"> & {
  assignments: Array<DeliveryPlanDraft["assignments"][number] & { id: number; planId: number }>;
  id: number;
  createdBy: string;
  updatedBy: string;
  publishedAt: Date;
  createdAt: Date;
  updatedAt: Date;
};
const memoryDeliveryPlans: MemoryDeliveryPlan[] = [];

const memoryParameters = [
  { id: 1, key: "jornada_base_minutos", name: "Jornada base (minutos)", value: 540, unit: "min (9h)", scope: "Asistencia · Rutas", description: "Jornada ordinaria diaria antes de horas extra", updatedBy: "Sistema", updatedAt: now },
  { id: 2, key: "tarifa_hora_extra", name: "Tarifa hora extra (Asistencia)", value: 47.08, unit: "C$/h", scope: "Asistencia", description: "Base: TOTAL/PROMEDIO × C$47.08", updatedBy: "Sistema", updatedAt: now },
  { id: 3, key: "tarifa_he_ruta", name: "Tarifa hora extra ruta (Auxiliares)", value: 84, unit: "C$/h", scope: "Efectividad", description: "Hora extra de auxiliares en ruta", updatedBy: "Sistema", updatedAt: now },
  { id: 4, key: "viatico_por_comida", name: "Viático desayuno / cena", value: 90, unit: "C$", scope: "Asistencia · Rutas", description: "Aplica si entrada <= 06:00 (desayuno) o salida >= 18:00 (cena)", updatedBy: "Sistema", updatedAt: now },
  { id: 5, key: "salario_diario_ruta", name: "Salario diario ruta", value: 378, unit: "C$/día", scope: "Efectividad", description: "Salario base diario por integrante en ruta", updatedBy: "Sistema", updatedAt: now },
  { id: 6, key: "precio_litro", name: "Costo combustible por litro", value: 42.19, unit: "C$/L", scope: "Combustible", description: "Precio de referencia por litro", updatedBy: "Sistema", updatedAt: now },
  { id: 7, key: "rendimiento_hino_flete", name: "Rendimiento Hino-Flete", value: 15, unit: "km/gal", scope: "Hino-Flete", description: "Rendimiento estándar en hoja Hino-Flete", updatedBy: "Sistema", updatedAt: now },
  { id: 8, key: "rendimiento_efectividad", name: "Rendimiento Efectividad", value: 13, unit: "km/gal", scope: "Efectividad", description: "Rendimiento estándar en hoja Efectividad", updatedBy: "Sistema", updatedAt: now },
  { id: 9, key: "cpk_hino", name: "CPK HINO", value: 15.824, unit: "C$/km", scope: "Flota", description: "Costo por kilómetro camión Hino", updatedBy: "Sistema", updatedAt: now },
  { id: 10, key: "cpk_isuzu", name: "CPK ISUZU", value: 5.859, unit: "C$/km", scope: "Flota", description: "Costo por kilómetro camión Isuzu", updatedBy: "Sistema", updatedAt: now },
  { id: 11, key: "cpk_jac", name: "CPK JAC", value: 5.859, unit: "C$/km", scope: "Flota", description: "Costo por kilómetro camión JAC", updatedBy: "Sistema", updatedAt: now },
  { id: 12, key: "precio_promedio_caja", name: "Valor promedio por caja", value: 1600, unit: "C$/caja", scope: "Efectividad", description: "Base para despacho de cajas (preventa / 1600)", updatedBy: "Sistema", updatedAt: now },
];

function buildInitialAttendance() {
  const samples = [
    { id: 1, employeeId: 1, employeeCode: "1006440", employeeName: "ERVIN ANTONIO PEREZ", jobTitle: "Auxiliar de Reparto", center: "ALMACEN" as const, shift: "DIURNO" as const, date: "2026-12-18", entryTime: "06:00", exitTime: "17:00", observations: "Jornada normal" },
    { id: 2, employeeId: 2, employeeCode: "1000519", employeeName: "MARVIN JAVIER ALEGRIA FRANKLIN", jobTitle: "Auxiliar de Reparto", center: "ALMACEN" as const, shift: "DIURNO" as const, date: "2026-12-18", entryTime: "05:45", exitTime: "18:15", observations: "Aplica desayuno y cena" },
    { id: 3, employeeId: 3, employeeCode: "1006080", employeeName: "EDGARD ALEXANDER RUIZ AGUIRRE", jobTitle: "Auxiliar de Reparto", center: "MANAGUA" as const, shift: "DIURNO" as const, date: "2026-12-18", entryTime: "06:00", exitTime: "19:30", observations: "Ruta Mayoreo" },
    { id: 4, employeeId: 4, employeeCode: "1006109", employeeName: "VICTOR MANUEL HERNANDEZ RAMIREZ", jobTitle: "Auxiliar de Reparto", center: "MANAGUA" as const, shift: "DIURNO" as const, date: "2026-12-18", entryTime: "06:30", exitTime: null, observations: "En ruta" },
    { id: 5, employeeId: 5, employeeCode: "1612261", employeeName: "JANIER JOSUE ARCE PALMA", jobTitle: "Auxiliar de Reparto", center: "ESTELI" as const, shift: "DIURNO" as const, date: "2026-12-18", entryTime: "05:30", exitTime: "18:30", observations: "Ruta Estelí" },
    { id: 6, employeeId: 6, employeeCode: "1006529", employeeName: "FRANCISCO ISRAEL RAMIREZ AREVALO", jobTitle: "Auxiliar de Reparto", center: "ESTELI" as const, shift: "DIURNO" as const, date: "2026-12-18", entryTime: null, exitTime: null, observations: "Ausencia reportada" },
  ];
  return samples.map((s) => {
    const calc = calculateAttendance({ entryTime: s.entryTime, exitTime: s.exitTime, shift: s.shift });
    return {
      ...s,
      exitDate: s.date,
      workedMinutes: calc.workedMinutes,
      baseMinutes: calc.baseMinutes,
      overtimeMinutes: calc.overtimeMinutes,
      breakfastAllowance: calc.breakfastAllowance,
      dinnerAllowance: calc.dinnerAllowance,
      overtimeCost: calc.overtimeCost,
      status: calc.status,
      clientSyncId: `seed-att-${s.id}`,
      createdByUserId: null as number | null,
      createdBy: "Sistema",
      updatedBy: "Sistema",
      createdAt: now,
      updatedAt: now,
    };
  });
}

function buildInitialHinoTrips() {
  const samples = [
    { id: 1, date: "2026-12-15", unitType: "Hino" as const, destination: "Cross Jinotega", km: 132, management: "Norte Cross Docking", carrierName: "Rotador (DISMANA)", projectedLiters: 50, executedLiters: null, projectedFreightCost: 5000, executedFreightCost: 0, invoiceNumber: "N/A", status: "EJECUTADO", observations: "Jinotega Cross" },
    { id: 2, date: "2026-12-15", unitType: "Hino" as const, destination: "Cross Somoto", km: 144, management: "Norte Cross Docking", carrierName: "Rotador (DISMANA)", projectedLiters: 50, executedLiters: null, projectedFreightCost: 5000, executedFreightCost: 0, invoiceNumber: "N/A", status: "EJECUTADO", observations: "Somoto Cross" },
    { id: 3, date: "2026-12-16", unitType: "Flete" as const, destination: "Chinandega", km: 276, management: "Cross Docking", carrierName: "Jhonny Cruz", projectedLiters: 90, executedLiters: 90, projectedFreightCost: 5000, executedFreightCost: 5000, invoiceNumber: "724", status: "EJECUTADO", observations: "Chinandega Cross" },
    { id: 4, date: "2026-12-17", unitType: "Hino" as const, destination: "Masaya / Granada", km: 54, management: "Cross Docking", carrierName: "Rotador (DISMANA)", projectedLiters: 25, executedLiters: null, projectedFreightCost: 3200, executedFreightCost: 0, invoiceNumber: "N/A", status: "PROVISION", observations: "Provisión semanal" },
  ];
  return samples.map((s) => {
    const calc = calculateHinoTrip(s);
    return {
      ...s,
      ...calc,
      clientSyncId: `seed-hino-${s.id}`,
      createdByUserId: null as number | null,
      createdBy: "Sistema",
      updatedBy: "Sistema",
      createdAt: now,
    };
  });
}

function buildInitialDeliveryRoutes() {
  const samples = [
    { id: 1, date: "2026-12-15", cd: "DISMANA", deliveryGroup: "Jimy", driverCount: 1, assistantCount: 2, truckType: "JAC" as const, hhRoute: "MANMR12", channel: "MAYOREO", invoicedPresale: 114305, presaleCode: "MANMP02", destination: "RUTA 1 - MP02", clientsCount: 6, routeStart: "06:36", routeEnd: "13:25", km: 70, externalFreightCost: 0, returnAmount: 0, returnReasonCode: "OK", returnConcept: "Entrega Exitosa", returnArea: "Entregas Exitosas", completeDeliveries: 6 },
    { id: 2, date: "2026-12-15", cd: "DISMANA", deliveryGroup: "William", driverCount: 1, assistantCount: 2, truckType: "HINO" as const, hhRoute: "MANMR05", channel: "MAYOREO", invoicedPresale: 47753, presaleCode: "ORIENTAL", destination: "MPORIENTAL", clientsCount: 4, routeStart: "06:28", routeEnd: "19:00", km: 20, externalFreightCost: 0, returnAmount: 94, returnReasonCode: "AL03", returnConcept: "Producto Dañado", returnArea: "Almacen", completeDeliveries: 3 },
    { id: 3, date: "2026-12-16", cd: "DISMANA", deliveryGroup: "Helmut", driverCount: 1, assistantCount: 2, truckType: "HINO" as const, hhRoute: "MANMR08", channel: "MAYOREO", invoicedPresale: 487867, presaleCode: "MANMP05", destination: "RUTA 1 - MP05", clientsCount: 4, routeStart: "04:45", routeEnd: "14:44", km: 360, externalFreightCost: 0, returnAmount: 0, returnReasonCode: "OK", returnConcept: "Entrega Exitosa", returnArea: "Entregas Exitosas", completeDeliveries: 4 },
    { id: 4, date: "2026-12-16", cd: "DISMANA", deliveryGroup: "Wilber", driverCount: 1, assistantCount: 2, truckType: "ISUZU" as const, hhRoute: "MANSR01", channel: "MODERNO", invoicedPresale: 45642, presaleCode: "MANR01", destination: "RUTA 1 - R01", clientsCount: 25, routeStart: "06:20", routeEnd: "15:20", km: 50, externalFreightCost: 0, returnAmount: 0, returnReasonCode: "OK", returnConcept: "Entrega Exitosa", returnArea: "Entregas Exitosas", completeDeliveries: 25 },
    { id: 5, date: "2026-12-17", cd: "ESTELI", deliveryGroup: "Luis L", driverCount: 1, assistantCount: 1, truckType: "HINO" as const, hhRoute: "ESTSR01", channel: "MAYOREO", invoicedPresale: 346063, presaleCode: "ESTMP01", destination: "RUTA 1 - EMP01", clientsCount: 15, routeStart: "05:00", routeEnd: "13:45", km: 138, externalFreightCost: 0, returnAmount: 0, returnReasonCode: "OK", returnConcept: "Entrega Exitosa", returnArea: "Entregas Exitosas", completeDeliveries: 15 },
    { id: 6, date: "2026-12-17", cd: "DISMANA", deliveryGroup: "Tercero", driverCount: 0, assistantCount: 0, truckType: "FLETE" as const, hhRoute: "N/C", channel: "OPERADORES", invoicedPresale: 173887, presaleCode: "CENTRALIZADO", destination: "CEN04", clientsCount: 1, routeStart: null, routeEnd: null, km: 0, externalFreightCost: 4000, returnAmount: 0, returnReasonCode: "OK", returnConcept: "Entrega Exitosa", returnArea: "Entregas Exitosas", completeDeliveries: 1 },
  ];
  return samples.map((s) => {
    const calc = calculateDeliveryRoute(s);
    return {
      ...s,
      ...calc,
      clientSyncId: `seed-route-${s.id}`,
      createdByUserId: null as number | null,
      createdBy: "Sistema",
      updatedBy: "Sistema",
      unitCapacity: calc.capacity,
      capacityGroupId: null as string | null,
      createdAt: now,
    };
  });
}

const memoryAttendance = buildInitialAttendance();
const memoryHinoTrips = buildInitialHinoTrips();
const memoryDeliveryRoutes = buildInitialDeliveryRoutes();
const memoryAuditLogs = [
  {
    id: 1,
    userId: 2 as number | null,
    userName: "María Torres",
    userRole: "auditor",
    action: "Validó regla de viáticos",
    entityType: "Parámetro",
    entityId: "viatico_por_comida",
    previousValue: "< 06:00 / > 18:00",
    newValue: "<= 06:00 / >= 18:00",
    reason: "Unificación oficial según política de asistencia",
    createdAt: now,
  },
  {
    id: 2,
    userId: 1 as number | null,
    userName: "Admin Sistema",
    userRole: "admin",
    action: "Corrigió fórmula CPK Flete",
    entityType: "Efectividad",
    entityId: "FLETE / FURGON",
    previousValue: "15.824 (HINO fallback)",
    newValue: "Tarifa flete externo / 0",
    reason: "Evitar doble cobro en flota terciarizada",
    createdAt: now,
  },
];

// ============================================================================
// Helpers de autenticación y usuarios (compatibles con PostgreSQL y fallback)
// ============================================================================

export async function authenticateByNameAndCode(name: string, code: string): Promise<SeedUser | null> {
  const normalizedName = name.trim().toLowerCase();
  const normalizedCode = code.trim();
  if (!normalizedName || !normalizedCode) return null;

  const db = await getDb();
  if (db) {
    const allUsers = await db.user.findMany({ where: { isActive: true } });
    const matched = allUsers.find(
      (u) =>
        safeEqualSecret(u.name.trim().toLowerCase(), normalizedName) &&
        safeEqualSecret(u.employeeCode.trim(), normalizedCode)
    );
    if (!matched) return null;
    await db.user.update({ where: { id: matched.id }, data: { lastSignedIn: new Date() } });
    return matched as SeedUser;
  }

  assertMemoryFallbackAllowed();
  const memMatch = memoryUsers.find(
    (u) =>
      u.isActive &&
      safeEqualSecret(u.employeeCode.trim(), normalizedCode) &&
      safeEqualSecret(u.name.trim().toLowerCase(), normalizedName)
  );
  if (memMatch) {
    memMatch.lastSignedIn = new Date();
    return memMatch;
  }
  return null;
}

export async function getUserByOpenId(openId: string): Promise<SeedUser | undefined> {
  const db = await getDb();
  if (db) {
    const result = await db.user.findUnique({ where: { openId } });
    return result ? (result as unknown as SeedUser) : undefined;
  }
  assertMemoryFallbackAllowed();
  return memoryUsers.find((u) => u.openId === openId);
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) {
    const existing = memoryUsers.find((u) => u.openId === user.openId);
    if (existing) {
      Object.assign(existing, user, { updatedAt: new Date() });
    } else {
      memoryUsers.push({
        id: memoryUsers.length + 1,
        openId: user.openId,
        name: user.name ?? "Colaborador",
        employeeCode: user.employeeCode ?? "0000",
        email: user.email ?? null,
        loginMethod: user.loginMethod ?? "credentials",
        teamRole: user.teamRole ?? null,
        role: (user.role as SeedUser["role"]) ?? "user",
        center: (user.center as SeedUser["center"]) ?? "MANAGUA",
        jobTitle: user.jobTitle ?? "Auxiliar de Reparto",
        shift: (user.shift as SeedUser["shift"]) ?? "DIURNO",
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignedIn: user.lastSignedIn ?? new Date(),
      });
    }
    return;
  }

  await db.user.upsert({
    where: { openId: user.openId },
    update: {
      name: user.name ?? undefined,
      email: user.email ?? undefined,
      loginMethod: user.loginMethod ?? undefined,
      teamRole: user.teamRole ?? undefined,
      role: user.role ?? undefined,
      lastSignedIn: user.lastSignedIn ?? new Date(),
      updatedAt: new Date(),
    },
    create: {
      openId: user.openId,
      name: user.name ?? "Colaborador",
      employeeCode: user.employeeCode ?? "0000",
      email: user.email ?? null,
      loginMethod: user.loginMethod ?? "credentials",
      teamRole: user.teamRole ?? null,
      role: user.role ?? "user",
      lastSignedIn: user.lastSignedIn ?? new Date(),
    },
  });
}

export async function createUserIfAbsent(user: InsertUser): Promise<{ inserted: boolean }> {
  const existing = await getUserByOpenId(user.openId);
  if (existing) return { inserted: false };
  await upsertUser(user);
  return { inserted: true };
}

export async function updateUserTeamRole(
  openId: string,
  expectedRole: string | null,
  teamRole: string | null,
  lastSignedIn: Date
): Promise<{ updated: boolean }> {
  const db = await getDb();
  if (!db) {
    const u = memoryUsers.find((item) => item.openId === openId && item.teamRole === expectedRole);
    if (!u) return { updated: false };
    u.teamRole = teamRole;
    u.lastSignedIn = lastSignedIn;
    return { updated: true };
  }
  const updated = await db.user.updateMany({
    where: { openId, teamRole: expectedRole },
    data: { teamRole, lastSignedIn },
  });
  return { updated: updated.count === 1 };
}

// ============================================================================
// Parámetros de negocio
// ============================================================================

export async function listParameters() {
  const db = await getDb();
  if (db) {
    return db.parameter.findMany({ orderBy: { key: "asc" } });
  }
  assertMemoryFallbackAllowed();
  return memoryParameters;
}

export async function saveParameter(input: { key: string; name: string; value: number; unit: string; scope: string; description?: string }, actorName: string, actorRole: string, id?: number, actorUserId?: number) {
  const client = await getDb();
  if (!client) throw new Error("Configura NeonDB para administrar parámetros.");
  const before = id ? await client.parameter.findUnique({ where: { id } }) : null;
  const saved = id
    ? await client.parameter.update({ where: { id }, data: { ...input, description: input.description || null, updatedBy: actorName } })
    : await client.parameter.create({ data: { ...input, description: input.description || null, updatedBy: actorName } });
  await addAuditLog({ userId: actorUserId ?? null, userName: actorName, userRole: actorRole, action: id ? "Actualizó parámetro" : "Creó parámetro", entityType: "Parámetro", entityId: saved.key, previousValue: before ? JSON.stringify(before) : null, newValue: JSON.stringify(saved), reason: null });
  return saved;
}

export async function removeParameter(id: number, actorName: string, actorRole: string, actorUserId?: number) {
  const client = await getDb();
  if (!client) throw new Error("Configura NeonDB para administrar parámetros.");
  const before = await client.parameter.delete({ where: { id } });
  await addAuditLog({ userId: actorUserId ?? null, userName: actorName, userRole: actorRole, action: "Eliminó parámetro", entityType: "Parámetro", entityId: before.key, previousValue: JSON.stringify(before), newValue: null, reason: null });
  return { success: true };
}

export async function listCatalogEntries(category?: CatalogCategory) {
  const client = await getDb();
  if (!client) return [];
  return client.catalogEntry.findMany({ where: { ...(category ? { category } : {}), isActive: true }, orderBy: [{ category: "asc" }, { name: "asc" }] });
}

export async function saveCatalogEntry(input: { category: CatalogCategory; code: string; name: string; city?: string; account?: string; numericValue?: number; description?: string }, actorName: string, actorRole: string, id?: number, actorUserId?: number) {
  const client = await getDb();
  if (!client) throw new Error("NeonDB no está disponible para modificar catálogos.");
  const before = id ? await client.catalogEntry.findUnique({ where: { id } }) : null;
  const data = { ...input, city: input.city || null, account: input.account || null, numericValue: input.numericValue ?? null, description: input.description || null };
  const saved = id ? await client.catalogEntry.update({ where: { id }, data }) : await client.catalogEntry.create({ data });
  await addAuditLog({ userId: actorUserId ?? null, userName: actorName, userRole: actorRole, action: id ? "Actualizó catálogo" : "Creó catálogo", entityType: `Catálogo ${saved.category}`, entityId: saved.code, previousValue: before ? JSON.stringify(before) : null, newValue: JSON.stringify(saved), reason: null });
  return saved;
}

export async function deactivateCatalogEntry(id: number, actorName: string, actorRole: string, actorUserId?: number) {
  const client = await getDb();
  if (!client) throw new Error("NeonDB no está disponible para modificar catálogos.");
  const before = await client.catalogEntry.findUnique({ where: { id } });
  const saved = await client.catalogEntry.update({ where: { id }, data: { isActive: false } });
  await addAuditLog({ userId: actorUserId ?? null, userName: actorName, userRole: actorRole, action: "Desactivó elemento de catálogo", entityType: `Catálogo ${saved.category}`, entityId: saved.code, previousValue: before ? JSON.stringify(before) : null, newValue: JSON.stringify(saved), reason: null });
  return { success: true };
}

export async function getFormulaParams(): Promise<FormulaParams> {
  const rows = await listParameters();
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    baseJourneyMinutes: map.get("jornada_base_minutos") ?? DEFAULT_FORMULA_PARAMS.baseJourneyMinutes,
    overtimeHourlyRate: map.get("tarifa_hora_extra") ?? DEFAULT_FORMULA_PARAMS.overtimeHourlyRate,
    routeOvertimeHourlyRate: map.get("tarifa_he_ruta") ?? DEFAULT_FORMULA_PARAMS.routeOvertimeHourlyRate,
    breakfastCutoffMinutes: DEFAULT_FORMULA_PARAMS.breakfastCutoffMinutes,
    dinnerCutoffMinutes: DEFAULT_FORMULA_PARAMS.dinnerCutoffMinutes,
    mealAllowanceAmount: map.get("viatico_por_comida") ?? DEFAULT_FORMULA_PARAMS.mealAllowanceAmount,
    dailyRouteSalary: map.get("salario_diario_ruta") ?? DEFAULT_FORMULA_PARAMS.dailyRouteSalary,
    fuelPricePerLiter: map.get("precio_litro") ?? DEFAULT_FORMULA_PARAMS.fuelPricePerLiter,
    hinoYieldKmPerGallon: map.get("rendimiento_hino_flete") ?? DEFAULT_FORMULA_PARAMS.hinoYieldKmPerGallon,
    deliveryYieldKmPerGallon: map.get("rendimiento_efectividad") ?? DEFAULT_FORMULA_PARAMS.deliveryYieldKmPerGallon,
    cpkHino: map.get("cpk_hino") ?? DEFAULT_FORMULA_PARAMS.cpkHino,
    cpkIsuzu: map.get("cpk_isuzu") ?? DEFAULT_FORMULA_PARAMS.cpkIsuzu,
    cpkJac: map.get("cpk_jac") ?? DEFAULT_FORMULA_PARAMS.cpkJac,
    avgBoxPrice: map.get("precio_promedio_caja") ?? DEFAULT_FORMULA_PARAMS.avgBoxPrice,
  };
}

export async function updateParameterValue(key: string, value: number, userName: string, userRole: string, reason?: string, actorUserId?: number) {
  const db = await getDb();
  let prevValue = "";
  if (db) {
    const existing = await db.parameter.findUnique({ where: { key } });
    if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "El parámetro no existe." });
    prevValue = String(existing.value);
    await db.parameter.update({ where: { key }, data: { value, updatedBy: userName, updatedAt: new Date() } });
    await addAuditLog({ userId: actorUserId ?? null, userName, userRole, action: "Actualizó parámetro", entityType: "Parámetro", entityId: key, previousValue: prevValue, newValue: String(value), reason: reason || "Ajuste administrativo" });
    return db.parameter.findMany({ orderBy: { key: "asc" } });
  }
  assertMemoryFallbackAllowed();
  const item = memoryParameters.find((p) => p.key === key);
  if (item) {
    prevValue = String(item.value);
    item.value = value;
    item.updatedBy = userName;
    item.updatedAt = new Date();
    memoryAuditLogs.unshift({
      id: memoryAuditLogs.length + 1,
      userId: actorUserId ?? null,
      userName,
      userRole,
      action: "Actualizó parámetro",
      entityType: "Parámetro",
      entityId: key,
      previousValue: prevValue,
      newValue: String(value),
      reason: reason || "Ajuste administrativo",
      createdAt: new Date(),
    });
  }
  return memoryParameters;
}

// ============================================================================
// Empleados & Asistencia
// ============================================================================

export async function listEmployees() {
  const db = await getDb();
  if (db) {
    try {
      return await db.employee.findMany({ orderBy: [{ center: "asc" }, { name: "asc" }] });
    } catch (err) {
      console.warn("[Database] listEmployees failed:", err);
      throw new Error("No se pudo consultar el personal en NeonDB.");
    }
  }
  return memoryEmployees;
}

export async function getDeliveryPlan(center: "MANAGUA" | "ESTELI", date: string) {
  const client = await getDb();
  if (client) {
    return client.deliveryPlan.findUnique({
      where: { date_center: { date, center } },
      include: { assignments: { orderBy: [{ channel: "asc" }, { id: "asc" }] } },
    });
  }
  assertMemoryFallbackAllowed();
  return memoryDeliveryPlans.find((plan) => plan.center === center && plan.date === date) ?? null;
}

export async function listDeliveryPlanRecipients(center: "MANAGUA" | "ESTELI") {
  const client = await getDb();
  if (client) {
    return client.user.findMany({
      where: { role: "user", center, isActive: true, jobTitle: { contains: "reparto", mode: "insensitive" } },
      select: { id: true, name: true, employeeCode: true },
      orderBy: { name: "asc" },
    });
  }
  assertMemoryFallbackAllowed();
  return memoryUsers.filter((user) => user.role === "user" && user.center === center && user.isActive && /reparto/i.test(user.jobTitle ?? ""));
}

export async function saveDeliveryPlan(input: DeliveryPlanDraft, actorName: string, actorRole: string) {
  const client = await getDb();
  let previous: unknown = null;
  let saved: Prisma.DeliveryPlanGetPayload<{ include: { assignments: true } }> | MemoryDeliveryPlan;
  if (client) {
    const before = await client.deliveryPlan.findUnique({
      where: { date_center: { date: input.date, center: input.center } },
      include: { assignments: { orderBy: { id: "asc" } } },
    });
    previous = before;
    const basePlan = before
      ? await client.deliveryPlan.update({
          where: { id: before.id },
          data: {
            updatedBy: actorName,
            publishedAt: new Date(),
            rotators: input.rotators,
            vacationCoverage: input.vacationCoverage,
          },
        })
      : await client.deliveryPlan.create({
          data: {
            date: input.date,
            center: input.center,
            rotators: input.rotators,
            vacationCoverage: input.vacationCoverage,
            createdBy: actorName,
            updatedBy: actorName,
          },
        });
    await client.deliveryPlanAssignment.deleteMany({ where: { planId: basePlan.id } });
    if (input.assignments.length > 0) {
      await client.deliveryPlanAssignment.createMany({
        data: input.assignments.map((assignment) => ({ ...assignment, planId: basePlan.id })),
      });
    }
    saved = await client.deliveryPlan.findUniqueOrThrow({
      where: { id: basePlan.id },
      include: { assignments: { orderBy: [{ channel: "asc" }, { id: "asc" }] } },
    });
  } else {
    const index = memoryDeliveryPlans.findIndex((plan) => plan.date === input.date && plan.center === input.center);
    const before = index >= 0 ? memoryDeliveryPlans[index] : null;
    previous = before;
    const now = new Date();
    const id = before?.id ?? memoryDeliveryPlans.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    const plan: MemoryDeliveryPlan = {
      ...input,
      id,
      assignments: input.assignments.map((assignment, index) => ({ ...assignment, id: id * 1000 + index + 1, planId: id })),
      createdBy: before?.createdBy ?? actorName,
      updatedBy: actorName,
      publishedAt: now,
      createdAt: before?.createdAt ?? now,
      updatedAt: now,
    };
    if (before) memoryDeliveryPlans[index] = plan;
    else memoryDeliveryPlans.unshift(plan);
    saved = plan;
  }
  await addAuditLog({ userName: actorName, userRole: actorRole, action: previous ? "Actualizó plan diario de reparto" : "Publicó plan diario de reparto", entityType: "Plan diario de reparto", entityId: `${input.center} · ${input.date}`, previousValue: previous ? JSON.stringify(previous) : null, newValue: JSON.stringify(saved), reason: null });
  return saved;
}

const CENTER_LABELS: Record<"ALMACEN" | "MANAGUA" | "ESTELI", string> = {
  ALMACEN: "Almacén",
  MANAGUA: "Managua",
  ESTELI: "Estelí",
};

export async function saveEmployee(input: { code: string; name: string; center: "ALMACEN" | "MANAGUA" | "ESTELI"; jobTitle: string; shift: "DIURNO" | "NOCTURNO" }, actorName: string, actorRole: string, id?: number, actorUserId?: number) {
  const client = await getDb();
  if (!client) throw new Error("Configura NeonDB para administrar el catálogo.");
  const before = id ? await client.employee.findUnique({ where: { id } }) : null;
  if (id && !before) {
    throw new TRPCError({ code: "NOT_FOUND", message: "El colaborador ya no existe." });
  }
  const conflict = await client.employee.findUnique({
    where: { center_code: { center: input.center, code: input.code } },
  });
  if (conflict && conflict.id !== id) {
    const centerLabel = CENTER_LABELS[input.center];
    const message = conflict.isActive
      ? `Ya existe un colaborador activo con el código ${input.code} en ${centerLabel}: ${conflict.name}. Usa otro código o sede.`
      : `Ya existe un colaborador inactivo con el código ${input.code} en ${centerLabel}: ${conflict.name}. Cambia el filtro Estado a "Inactivos" o "Todos" si deseas reactivarlo, o usa otro código.`;
    throw new TRPCError({ code: "CONFLICT", message });
  }
  let saved;
  try {
    saved = id ? await client.employee.update({ where: { id }, data: input }) : await client.employee.create({ data: input });
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "P2002") {
      throw new TRPCError({
        code: "CONFLICT",
        message: `Ya existe un colaborador con el código ${input.code} en ${CENTER_LABELS[input.center]}. Usa otro código o sede.`,
      });
    }
    throw err;
  }
  await addAuditLog({ userId: actorUserId ?? null, userName: actorName, userRole: actorRole, action: id ? "Actualizó colaborador" : "Creó colaborador", entityType: "Catálogo de personal", entityId: String(saved.id), previousValue: before ? JSON.stringify(before) : null, newValue: JSON.stringify(saved), reason: null });
  return saved;
}

export async function deactivateEmployee(id: number, actorName: string, actorRole: string, actorUserId?: number) {
  const client = await getDb();
  if (!client) throw new Error("Configura NeonDB para administrar el catálogo.");
  const before = await client.employee.findUnique({ where: { id } });
  const saved = await client.employee.update({ where: { id }, data: { isActive: false } });
  await addAuditLog({ userId: actorUserId ?? null, userName: actorName, userRole: actorRole, action: "Desactivó colaborador", entityType: "Catálogo de personal", entityId: String(id), previousValue: before ? JSON.stringify(before) : null, newValue: JSON.stringify(saved), reason: null });
  return saved;
}

export async function reactivateEmployee(id: number, actorName: string, actorRole: string, actorUserId?: number) {
  const client = await getDb();
  if (!client) throw new Error("Configura NeonDB para administrar el catálogo.");
  const before = await client.employee.findUniqueOrThrow({ where: { id } });
  const saved = await client.employee.update({ where: { id }, data: { isActive: true } });
  await addAuditLog({ userId: actorUserId ?? null, userName: actorName, userRole: actorRole, action: "Reactivó colaborador", entityType: "Catálogo de personal", entityId: String(id), previousValue: JSON.stringify(before), newValue: JSON.stringify(saved), reason: null });
  return saved;
}

export async function listAttendance(filter?: { employeeCode?: string; center?: string; fromDate?: string; toDate?: string; search?: string; createdByUserId?: number; take?: number; skip?: number }) {
  const db = await getDb();
  let rows = memoryAttendance;
  if (db) {
    const search = filter?.search?.trim();
    const query = {
        select: { id: true, employeeId: true, employeeCode: true, employeeName: true, jobTitle: true, center: true, shift: true, date: true, exitDate: true, entryTime: true, exitTime: true, workedMinutes: true, baseMinutes: true, overtimeMinutes: true, breakfastAllowance: true, dinnerAllowance: true, overtimeCost: true, status: true, observations: true, clientSyncId: true, createdByUserId: true, createdBy: true, updatedBy: true, createdAt: true, updatedAt: true } as const,
        where: {
          ...(filter?.createdByUserId !== undefined ? { createdByUserId: filter.createdByUserId } : {}),
          ...(filter?.employeeCode ? { employeeCode: filter.employeeCode } : {}),
          ...(filter?.center && filter.center !== "TODOS" ? { center: filter.center as "ALMACEN" | "MANAGUA" | "ESTELI" } : {}),
          ...(filter?.fromDate || filter?.toDate ? { date: { ...(filter.fromDate ? { gte: filter.fromDate } : {}), ...(filter.toDate ? { lte: filter.toDate } : {}) } } : {}),
          ...(search ? { OR: [{ employeeName: { contains: search, mode: "insensitive" as const } }, { employeeCode: { contains: search, mode: "insensitive" as const } }] } : {}),
        },
        orderBy: [{ date: "desc" as const }, { id: "desc" as const }], take: filter?.take ?? 200, skip: filter?.skip ?? 0,
      };
    const dbRows = await db.attendanceRecord.findMany(query);
    return dbRows as unknown as typeof memoryAttendance;
  }
  return rows.filter((r) => {
    if (filter?.createdByUserId !== undefined && r.createdByUserId !== filter.createdByUserId) return false;
    if (filter?.employeeCode && r.employeeCode !== filter.employeeCode) return false;
    if (filter?.center && filter.center !== "TODOS" && r.center !== filter.center) return false;
    if (filter?.fromDate && r.date < filter.fromDate) return false;
    if (filter?.toDate && r.date > filter.toDate) return false;
    if (filter?.search && !`${r.employeeName} ${r.employeeCode}`.toLowerCase().includes(filter.search.toLowerCase())) return false;
    return true;
  }).slice(filter?.skip ?? 0, (filter?.skip ?? 0) + (filter?.take ?? 200));
}

export async function saveAttendanceCapture(input: {
  recordId?: number;
  employeeId: number;
  date: string;
  exitDate?: string | null;
  entryTime?: string | null;
  exitTime?: string | null;
  observations?: string;
  clientSyncId?: string;
  actorUserId?: number;
  actorName: string;
  actorRole: string;
  reason?: string;
}) {
  const emps = await listEmployees();
  const emp = emps.find((e) => e.id === input.employeeId && e.isActive);
  if (!emp) throw new Error("El colaborador seleccionado ya no está activo o no existe.");
  const params = await getFormulaParams();
  const calc = calculateAttendance(
    { entryTime: input.entryTime, exitTime: input.exitTime, entryDate: input.date, exitDate: input.exitDate ?? input.date, shift: emp.shift },
    params
  );

  const recordPayload = {
    employeeId: emp.id,
    employeeCode: emp.code,
    employeeName: emp.name,
    jobTitle: emp.jobTitle,
    center: emp.center,
    shift: emp.shift,
    date: input.date,
    exitDate: input.exitDate ?? input.date,
    entryTime: input.entryTime ?? null,
    exitTime: input.exitTime ?? null,
    workedMinutes: calc.workedMinutes,
    baseMinutes: calc.baseMinutes,
    overtimeMinutes: calc.overtimeMinutes,
    breakfastAllowance: calc.breakfastAllowance,
    dinnerAllowance: calc.dinnerAllowance,
    overtimeCost: calc.overtimeCost,
    status: calc.status,
    observations: input.observations ?? null,
    clientSyncId: input.clientSyncId ?? `srv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdByUserId: input.actorUserId ?? null,
    createdBy: input.actorName,
    updatedBy: input.actorName,
  };

  const db = await getDb();
  if (db) {
    try {
      const previous = input.recordId ? await db.attendanceRecord.findUnique({ where: { id: input.recordId } }) : null;
      if (input.recordId && !previous) throw new Error("El registro de asistencia ya no existe.");
      if (previous) assertRecordOwner(previous.createdByUserId, input.actorRole, input.actorUserId, "la asistencia");
      if (input.clientSyncId && !input.recordId) {
        const dup = await db.attendanceRecord.findUnique({ where: { clientSyncId: input.clientSyncId } });
        if (dup) {
          assertRecordOwner(dup.createdByUserId, input.actorRole, input.actorUserId, "la asistencia");
          return { record: dup, warning: calc.warning, deduplicated: true };
        }
      }
      const updateData = previous
        ? { ...recordPayload, clientSyncId: previous.clientSyncId, createdByUserId: previous.createdByUserId, createdBy: previous.createdBy }
        : recordPayload;
      let inserted;
      try {
        inserted = input.recordId
          ? await db.attendanceRecord.update({ where: { id: input.recordId }, data: updateData })
          : await db.attendanceRecord.create({ data: recordPayload });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (!/exitDate/i.test(message) || !/does not exist|unknown argument|column/i.test(message)) throw err;
        const { exitDate: _unsupportedExitDate, ...legacyPayload } = updateData;
        inserted = input.recordId
          ? await db.attendanceRecord.update({ where: { id: input.recordId }, data: legacyPayload })
          : await db.attendanceRecord.create({ data: legacyPayload });
      }
      await addAuditLog({
        userId: input.actorUserId ?? null,
        userName: input.actorName,
        userRole: input.actorRole,
        action: input.recordId ? "Corrigió asistencia" : "Registró asistencia",
        entityType: "Asistencia",
        entityId: `${emp.code} · ${input.date}`,
        previousValue: previous ? JSON.stringify(previous) : null,
        newValue: `${input.entryTime ?? "—"} / ${input.exitTime ?? "—"}`,
        reason: input.reason || input.observations || "Captura operativa",
      });
      return { record: inserted, warning: calc.warning, deduplicated: false };
    } catch (err) {
      if (err instanceof TRPCError) throw err;
      console.warn("[Database] saveAttendanceCapture failed:", err);
      throw new Error("No se pudo guardar la asistencia en NeonDB. Verifica la conexión y vuelve a intentar.");
    }
  }

  if (input.clientSyncId && !input.recordId) {
    const existing = memoryAttendance.find((r) => r.clientSyncId === input.clientSyncId);
    if (existing) {
      assertRecordOwner(existing.createdByUserId, input.actorRole, input.actorUserId, "la asistencia");
      return { record: existing, warning: calc.warning, deduplicated: true };
    }
  }

  if (input.recordId) {
    const index = memoryAttendance.findIndex((row) => row.id === input.recordId);
    if (index < 0) throw new Error("El registro de asistencia ya no existe.");
    const previous = memoryAttendance[index];
    assertRecordOwner(previous.createdByUserId, input.actorRole, input.actorUserId, "la asistencia");
    const updated = { ...previous, ...recordPayload, clientSyncId: previous.clientSyncId, createdByUserId: previous.createdByUserId, createdBy: previous.createdBy, updatedAt: new Date() };
    memoryAttendance[index] = updated as (typeof memoryAttendance)[number];
    memoryAuditLogs.unshift({ id: memoryAuditLogs.length + 1, userId: input.actorUserId ?? null, userName: input.actorName, userRole: input.actorRole, action: "Corrigió asistencia", entityType: "Asistencia", entityId: `${emp.code} · ${input.date}`, previousValue: JSON.stringify(previous), newValue: `${input.entryTime ?? "—"} / ${input.exitTime ?? "—"}`, reason: input.reason || input.observations || "Corrección de captura", createdAt: new Date() } as unknown as (typeof memoryAuditLogs)[number]);
    return { record: updated, warning: calc.warning, deduplicated: false };
  }
  const created = {
    id: memoryAttendance.reduce((max, row) => Math.max(max, row.id), 0) + 1,
    ...recordPayload,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  memoryAttendance.unshift(created as (typeof memoryAttendance)[number]);
  memoryAuditLogs.unshift({
    id: memoryAuditLogs.length + 1,
    userId: input.actorUserId ?? null,
    userName: input.actorName,
    userRole: input.actorRole,
    action: "Registró asistencia",
    entityType: "Asistencia",
    entityId: `${emp.code} · ${input.date}`,
    previousValue: null,
    newValue: `${input.entryTime ?? "—"} / ${input.exitTime ?? "—"}`,
    reason: input.reason || input.observations || "Captura operativa",
    createdAt: new Date(),
  } as unknown as (typeof memoryAuditLogs)[number]);
  return { record: created, warning: calc.warning, deduplicated: false };
}

export async function deleteAttendanceCapture(id: number, actorName: string, actorRole: string, actorUserId?: number) {
  const client = await getDb();
  if (client) {
    const existing = await client.attendanceRecord.findUnique({ where: { id } });
    if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "El registro de asistencia no existe." });
    assertRecordOwner(existing.createdByUserId, actorRole, actorUserId, "la asistencia");
    const previous = await client.attendanceRecord.delete({ where: { id } });
    await addAuditLog({ userId: actorUserId ?? null, userName: actorName, userRole: actorRole, action: "Eliminó asistencia", entityType: "Asistencia", entityId: `${previous.employeeCode} · ${previous.date}`, previousValue: JSON.stringify(previous), newValue: null, reason: "Corrección de digitación" });
    return { success: true };
  }
  const index = memoryAttendance.findIndex((row) => row.id === id);
  if (index < 0) throw new TRPCError({ code: "NOT_FOUND", message: "El registro de asistencia no existe." });
  assertRecordOwner(memoryAttendance[index].createdByUserId, actorRole, actorUserId, "la asistencia");
  const [previous] = memoryAttendance.splice(index, 1);
  memoryAuditLogs.unshift({ id: memoryAuditLogs.length + 1, userId: actorUserId ?? null, userName: actorName, userRole: actorRole, action: "Eliminó asistencia", entityType: "Asistencia", entityId: `${previous.employeeCode} · ${previous.date}`, previousValue: JSON.stringify(previous), newValue: null, reason: "Corrección de digitación", createdAt: new Date() } as unknown as (typeof memoryAuditLogs)[number]);
  return { success: true };
}

// ============================================================================
// Hino-Flete & Efectividad de Entrega
// ============================================================================

export async function listHinoTrips(filter?: { fromDate?: string; toDate?: string; search?: string; city?: string; createdByUserId?: number; take?: number; skip?: number }) {
  const db = await getDb();
  if (db) {
    try {
      const search = filter?.search?.trim();
      const rows = await db.hinoTrip.findMany({
        where: {
          ...(filter?.createdByUserId !== undefined ? { createdByUserId: filter.createdByUserId } : {}),
          ...(filter?.fromDate || filter?.toDate ? { date: { ...(filter.fromDate ? { gte: filter.fromDate } : {}), ...(filter.toDate ? { lte: filter.toDate } : {}) } } : {}),
          ...(filter?.city && filter.city !== "TODOS" ? { cd: { equals: filter.city, mode: "insensitive" } } : {}),
          ...(search ? { OR: [{ carrierName: { contains: search, mode: "insensitive" } }, { destination: { contains: search, mode: "insensitive" } }] } : {}),
        }, orderBy: [{ date: "desc" }, { id: "desc" }], take: filter?.take ?? 200, skip: filter?.skip ?? 0,
      });
      return rows;
    } catch (err) {
      console.warn("[Database] listHinoTrips failed:", err);
      throw new Error("No se pudieron consultar los viajes en NeonDB.");
    }
  }
  return memoryHinoTrips.filter((r) => (filter?.createdByUserId === undefined || r.createdByUserId === filter.createdByUserId) && (!filter?.fromDate || r.date >= filter.fromDate) && (!filter?.toDate || r.date <= filter.toDate) && (!filter?.city || filter.city === "TODOS" || r.cd.toLowerCase() === filter.city.toLowerCase()) && (!filter?.search || `${r.carrierName} ${r.destination}`.toLowerCase().includes(filter.search.toLowerCase()))).slice(filter?.skip ?? 0, (filter?.skip ?? 0) + (filter?.take ?? 200));
}

export async function saveHinoTrip(input: {
  id?: number;
  date: string;
  unitType: "Hino" | "Flete";
  destination: string;
  km: number;
  management: string;
  carrierName: string;
  projectedLiters: number;
  executedLiters?: number | null;
  projectedFreightCost: number;
  executedFreightCost: number;
  invoiceNumber?: string;
  status: "EJECUTADO" | "PROVISION";
  observations?: string;
  clientSyncId?: string;
  actorUserId?: number;
  actorName: string;
  actorRole: string;
}) {
  const params = await getFormulaParams();
  const calc = calculateHinoTrip(input, params);
  const managementCatalog = await listCatalogEntries("management_account");
  const managementEntry = managementCatalog.find((entry) => entry.code === input.management || entry.name === input.management);
  const payload = {
    date: input.date,
    month: calc.month,
    unitType: input.unitType,
    destination: input.destination,
    km: input.km,
    cpk: calc.cpk,
    gallons: calc.gallons,
    liters: calc.liters,
    management: input.management,
    carrierName: input.carrierName,
    projectedLiters: input.projectedLiters,
    executedLiters: calc.executedLiters,
    projectedFuelCost: calc.projectedFuelCost,
    executedFuelCost: calc.executedFuelCost,
    projectedFreightCost: input.projectedFreightCost,
    executedFreightCost: input.executedFreightCost,
    totalProjected: calc.totalProjected,
    totalExecuted: calc.totalExecuted,
    savings: calc.savings,
    invoiceNumber: input.invoiceNumber || "N/A",
    status: input.status,
    account: managementEntry?.account || calc.account,
    cd: managementEntry?.city || calc.cd,
    observations: input.observations ?? null,
    clientSyncId: input.clientSyncId ?? `hino-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdByUserId: input.actorUserId ?? null,
    createdBy: input.actorName,
    updatedBy: input.actorName,
  };

  const db = await getDb();
  if (db) {
    try {
      const previous = input.id ? await db.hinoTrip.findUnique({ where: { id: input.id } }) : null;
      if (input.id && !previous) throw new TRPCError({ code: "NOT_FOUND", message: "El viaje ya no existe." });
      if (previous) assertRecordOwner(previous.createdByUserId, input.actorRole, input.actorUserId, "el viaje Hino-Flete");
      const updateData = previous
        ? { ...payload, clientSyncId: previous.clientSyncId, createdByUserId: previous.createdByUserId, createdBy: previous.createdBy }
        : payload;
      const inserted = input.id
        ? await db.hinoTrip.update({ where: { id: input.id }, data: updateData })
        : await db.hinoTrip.create({ data: payload });
      await addAuditLog({ userId: input.actorUserId ?? null, userName: input.actorName, userRole: input.actorRole, action: input.id ? "Corrigió viaje Hino-Flete" : "Registró viaje Hino-Flete", entityType: "Hino-Flete", entityId: String(inserted.id), previousValue: previous ? JSON.stringify(previous) : null, newValue: JSON.stringify(inserted), reason: "Corrección/captura operativa" });
      return inserted;
    } catch (err) {
      if (err instanceof TRPCError || input.id) throw err;
      console.error("[Database] saveHinoTrip failed:", err);
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "No se pudo guardar el viaje en NeonDB." });
    }
  }
  assertMemoryFallbackAllowed();
  if (input.id) {
    const index = memoryHinoTrips.findIndex((row) => row.id === input.id);
    if (index < 0) throw new TRPCError({ code: "NOT_FOUND", message: "El viaje ya no existe." });
    const previous = memoryHinoTrips[index];
    assertRecordOwner(previous.createdByUserId, input.actorRole, input.actorUserId, "el viaje Hino-Flete");
    const updated = { ...previous, ...payload, clientSyncId: previous.clientSyncId, createdByUserId: previous.createdByUserId, createdBy: previous.createdBy };
    memoryHinoTrips[index] = updated as (typeof memoryHinoTrips)[number];
    return updated;
  }
  const created = { id: memoryHinoTrips.reduce((max, row) => Math.max(max, row.id), 0) + 1, ...payload, createdAt: new Date() };
  memoryHinoTrips.unshift(created as (typeof memoryHinoTrips)[number]);
  return created;
}

export async function deleteHinoTrip(id: number, actorName: string, actorRole: string, actorUserId?: number) {
  const client = await getDb();
  let previous;
  if (client) {
    const existing = await client.hinoTrip.findUnique({ where: { id } });
    if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "El viaje Hino-Flete no existe." });
    assertRecordOwner(existing.createdByUserId, actorRole, actorUserId, "el viaje Hino-Flete");
    previous = await client.hinoTrip.delete({ where: { id } });
  } else {
    const index = memoryHinoTrips.findIndex((row) => row.id === id);
    if (index < 0) throw new TRPCError({ code: "NOT_FOUND", message: "El viaje Hino-Flete no existe." });
    assertRecordOwner(memoryHinoTrips[index].createdByUserId, actorRole, actorUserId, "el viaje Hino-Flete");
    [previous] = memoryHinoTrips.splice(index, 1);
  }
  await addAuditLog({ userId: actorUserId ?? null, userName: actorName, userRole: actorRole, action: "Eliminó viaje Hino-Flete", entityType: "Hino-Flete", entityId: String(id), previousValue: JSON.stringify(previous), newValue: null, reason: "Corrección de digitación" });
  return { success: true };
}

export async function listDeliveryRoutes(filter?: { fromDate?: string; toDate?: string; search?: string; createdByUserId?: number; take?: number; skip?: number }) {
  const db = await getDb();
  if (db) {
    try {
      const search = filter?.search?.trim();
      const rows = await db.deliveryRoute.findMany({
        where: {
          ...(filter?.createdByUserId !== undefined ? { createdByUserId: filter.createdByUserId } : {}),
          ...(filter?.fromDate || filter?.toDate ? { date: { ...(filter.fromDate ? { gte: filter.fromDate } : {}), ...(filter.toDate ? { lte: filter.toDate } : {}) } } : {}),
          ...(search ? { OR: [{ destination: { contains: search, mode: "insensitive" } }, { deliveryGroup: { contains: search, mode: "insensitive" } }, { hhRoute: { contains: search, mode: "insensitive" } }, { presaleCode: { contains: search, mode: "insensitive" } }] } : {}),
        }, orderBy: [{ date: "desc" }, { id: "desc" }], take: filter?.take ?? 200, skip: filter?.skip ?? 0,
      });
      return rows;
    } catch (err) {
      console.warn("[Database] listDeliveryRoutes failed:", err);
      throw new Error("No se pudieron consultar las rutas en NeonDB.");
    }
  }
  return memoryDeliveryRoutes.filter((r) => (filter?.createdByUserId === undefined || r.createdByUserId === filter.createdByUserId) && (!filter?.fromDate || r.date >= filter.fromDate) && (!filter?.toDate || r.date <= filter.toDate) && (!filter?.search || `${r.destination} ${r.deliveryGroup} ${r.hhRoute} ${r.presaleCode}`.toLowerCase().includes(filter.search.toLowerCase()))).slice(filter?.skip ?? 0, (filter?.skip ?? 0) + (filter?.take ?? 200));
}

export async function getDeliveryKpisByChannel(ownerUserId?: number) {
  const client = await getDb();
  if (client) {
    try {
      const groups = await client.deliveryRoute.groupBy({
        by: ["channel"],
        where: ownerUserId !== undefined ? { createdByUserId: ownerUserId } : {},
        _count: { _all: true },
        _sum: {
          invoicedPresale: true,
          returnAmount: true,
          capacity: true,
          clientsCount: true,
          completeDeliveries: true,
          totalRouteCost: true,
        },
      });
      return groups.map((g) => {
        const sales = g._sum.invoicedPresale ?? 0;
        const returns = g._sum.returnAmount ?? 0;
        const capacity = g._sum.capacity ?? 0;
        const clients = g._sum.clientsCount ?? 0;
        const complete = g._sum.completeDeliveries ?? 0;
        const totalCost = g._sum.totalRouteCost ?? 0;
        return {
          channel: g.channel,
          trips: g._count._all,
          sales,
          returns,
          returnPct: safeDivide(returns, sales),
          truckFill: safeDivide(sales, capacity),
          effectiveness: safeDivide(sales - returns, sales),
          otif: safeDivide(complete, clients),
          costPerDelivery: safeDivide(totalCost, clients),
          costToServePct: safeDivide(totalCost, sales),
        };
      });
    } catch (err) {
      console.error("[Database] getDeliveryKpisByChannel failed:", err);
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "No se pudieron consultar los KPIs por canal en NeonDB." });
    }
  }
  const routes = await listDeliveryRoutes({ createdByUserId: ownerUserId, take: 10000 });
  const channels = Array.from(new Set(routes.map((r) => r.channel)));
  return channels.map((channel) => {
    const list = routes.filter((r) => r.channel === channel);
    const trips = list.length;
    const sales = list.reduce((s, r) => s + r.invoicedPresale, 0);
    const returns = list.reduce((s, r) => s + r.returnAmount, 0);
    const capacity = list.reduce((s, r) => s + r.capacity, 0);
    const clients = list.reduce((s, r) => s + r.clientsCount, 0);
    const complete = list.reduce((s, r) => s + r.completeDeliveries, 0);
    const totalCost = list.reduce((s, r) => s + r.totalRouteCost, 0);
    return {
      channel,
      trips,
      sales,
      returns,
      returnPct: safeDivide(returns, sales),
      truckFill: safeDivide(sales, capacity),
      effectiveness: safeDivide(sales - returns, sales),
      otif: safeDivide(complete, clients),
      costPerDelivery: safeDivide(totalCost, clients),
      costToServePct: safeDivide(totalCost, sales),
    };
  });
}

export async function saveDeliveryRoute(input: {
  id?: number;
  date: string;
  cd: string;
  deliveryGroup: string;
  driverCount: number;
  assistantCount: number;
  truckType: string;
  capacity?: number;
  unitCapacity?: number;
  sharedWithId?: number;
  hhRoute: string;
  channel: string;
  invoicedPresale: number;
  presaleCode: string;
  destination: string;
  clientsCount: number;
  routeStart?: string | null;
  routeEnd?: string | null;
  km: number;
  externalFreightCost?: number;
  returnAmount: number;
  returnReasonCode: string;
  returnConcept: string;
  returnArea: string;
  completeDeliveries: number;
  clientSyncId?: string;
  actorUserId?: number;
  actorName?: string;
  actorRole?: string;
}) {
  const client = await getDb();
  const previous = client && input.id ? await client.deliveryRoute.findUnique({ where: { id: input.id } }) : null;
  const linked = client && input.sharedWithId ? await client.deliveryRoute.findUnique({ where: { id: input.sharedWithId } }) : null;
  if (input.id && client && !previous) throw new TRPCError({ code: "NOT_FOUND", message: "La ruta ya no existe." });
  if (previous) assertRecordOwner(previous.createdByUserId, input.actorRole, input.actorUserId, "la ruta de efectividad");
  if (input.sharedWithId && !linked) throw new TRPCError({ code: "NOT_FOUND", message: "La ruta compartida no existe." });
  if (linked) assertRecordOwner(linked.createdByUserId, input.actorRole, input.actorUserId, "la ruta compartida");
  if (linked && (linked.id === input.id || linked.date !== input.date || linked.cd !== input.cd || linked.truckType !== input.truckType || linked.capacityGroupId || previous?.capacityGroupId)) throw new Error("La ruta compartida debe ser de la misma fecha, sede y unidad, y no tener ya una distribución.");
  if (previous?.capacityGroupId && (previous.date !== input.date || previous.cd !== input.cd || previous.truckType !== input.truckType)) throw new Error("Para cambiar la unidad o fecha, elimina primero la distribución compartida.");
  const sibling = client && previous?.capacityGroupId ? await client.deliveryRoute.findFirst({ where: { capacityGroupId: previous.capacityGroupId, id: { not: previous.id } } }) : linked;
  if (sibling) assertRecordOwner(sibling.createdByUserId, input.actorRole, input.actorUserId, "la ruta vinculada");
  const unitCapacity = input.unitCapacity ?? previous?.unitCapacity ?? linked?.unitCapacity ?? linked?.capacity ?? TRUCK_CAPACITIES[input.truckType] ?? 350000;
  const capacity = sibling ? (input.capacity ?? previous?.capacity ?? unitCapacity / 2) : previous && input.capacity !== undefined ? input.capacity : unitCapacity;
  if (capacity < 0 || capacity > unitCapacity || unitCapacity <= 0) throw new Error("La capacidad asignada debe estar entre cero y la capacidad real de la unidad.");
  const capacityGroupId = sibling ? previous?.capacityGroupId ?? linked?.capacityGroupId ?? `cap-${crypto.randomUUID()}` : null;
  const secondary = Boolean(linked || (previous?.capacityGroupId && previous.driverCount === 0 && previous.assistantCount === 0));
  const params = await getFormulaParams();
  const calc = calculateDeliveryRoute({ ...input, capacity, driverCount: secondary ? 0 : input.driverCount, assistantCount: secondary ? 0 : input.assistantCount }, params);
  const payload = {
    date: input.date,
    week: calc.week,
    cd: input.cd,
    deliveryGroup: input.deliveryGroup,
    driverCount: secondary ? 0 : input.driverCount,
    assistantCount: secondary ? 0 : input.assistantCount,
    truckType: input.truckType,
    capacity: calc.capacity,
    unitCapacity,
    capacityGroupId,
    hhRoute: input.hhRoute,
    channel: input.channel,
    invoicedPresale: input.invoicedPresale,
    presaleCode: input.presaleCode,
    destination: input.destination,
    clientsCount: input.clientsCount,
    routeStart: input.routeStart ?? null,
    routeEnd: input.routeEnd ?? null,
    totalMinutes: calc.totalMinutes,
    km: input.km,
    cpkFreightCost: calc.cpkFreightCost,
    litersPerKm: calc.litersPerKm,
    fuelCostPerKm: calc.fuelCostPerKm,
    returnAmount: input.returnAmount,
    returnReasonCode: input.returnReasonCode,
    returnConcept: input.returnConcept,
    returnArea: input.returnArea,
    completeDeliveries: input.completeDeliveries,
    deliveryEffectiveness: calc.deliveryEffectiveness,
    capacityPct: calc.capacityPct,
    otif: calc.otif,
    baseSalary: calc.baseSalary,
    breakfastAllowance: calc.breakfastAllowance,
    dinnerAllowance: calc.dinnerAllowance,
    overtimeCost: calc.overtimeCost,
    overtimeMinutes: calc.overtimeMinutes,
    totalRouteCost: calc.totalRouteCost,
    costPerDelivery: calc.costPerDelivery,
    costPerKm: calc.costPerKm,
    revenuePerKm: calc.revenuePerKm,
    profitabilityPerKm: calc.profitabilityPerKm,
    profitabilityStatus: calc.profitabilityStatus,
    timePerDeliveryMinutes: calc.timePerDeliveryMinutes,
    boxesDispatched: calc.boxesDispatched,
    costPerBoxSent: calc.costPerBoxSent,
    clientSyncId: input.clientSyncId ?? `route-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdByUserId: input.actorUserId ?? null,
    createdBy: input.actorName ?? "Sistema",
    updatedBy: input.actorName ?? "Sistema",
  };

  const db = client;
  if (db) {
    try {
      const updateData = previous
        ? { ...payload, clientSyncId: previous.clientSyncId, createdByUserId: previous.createdByUserId, createdBy: previous.createdBy }
        : payload;
      const prevSibling = sibling
        ? {
            capacity: sibling.capacity,
            unitCapacity: sibling.unitCapacity,
            capacityGroupId: sibling.capacityGroupId,
            capacityPct: sibling.capacityPct,
          }
        : null;
      if (sibling) {
        const remaining = unitCapacity - capacity;
        await db.deliveryRoute.update({
          where: { id: sibling.id },
          data: {
            capacity: remaining,
            unitCapacity,
            capacityGroupId,
            capacityPct: safeDivide(sibling.invoicedPresale, remaining),
          },
        });
      }
      let inserted;
      try {
        inserted = input.id
          ? await db.deliveryRoute.update({ where: { id: input.id }, data: updateData })
          : await db.deliveryRoute.create({ data: payload });
      } catch (writeError) {
        if (sibling && prevSibling) {
          await db.deliveryRoute.update({ where: { id: sibling.id }, data: prevSibling }).catch(() => {});
        }
        throw writeError;
      }
      if (input.actorName && input.actorRole) await addAuditLog({ userId: input.actorUserId ?? null, userName: input.actorName, userRole: input.actorRole, action: input.id ? "Corrigió ruta de efectividad" : "Registró ruta de efectividad", entityType: "Efectividad de entrega", entityId: String(inserted.id), previousValue: previous ? JSON.stringify(previous) : null, newValue: JSON.stringify(inserted), reason: "Corrección/captura operativa" });
      return inserted;
    } catch (err) {
      throw err;
    }
  }
  if (input.id) {
    const index = memoryDeliveryRoutes.findIndex((row) => row.id === input.id);
    if (index < 0) throw new TRPCError({ code: "NOT_FOUND", message: "La ruta ya no existe." });
    const memPrev = memoryDeliveryRoutes[index];
    assertRecordOwner(memPrev.createdByUserId, input.actorRole, input.actorUserId, "la ruta de efectividad");
    const updated = { ...memPrev, ...payload, clientSyncId: memPrev.clientSyncId, createdByUserId: memPrev.createdByUserId, createdBy: memPrev.createdBy };
    memoryDeliveryRoutes[index] = updated as (typeof memoryDeliveryRoutes)[number];
    return updated;
  }
  const created = { id: memoryDeliveryRoutes.reduce((max, row) => Math.max(max, row.id), 0) + 1, ...payload, createdAt: new Date() };
  memoryDeliveryRoutes.unshift(created as unknown as (typeof memoryDeliveryRoutes)[number]);
  return created;
}

export async function deleteDeliveryRoute(id: number, actorName: string, actorRole: string, actorUserId?: number) {
  const client = await getDb();
  let previous;
  if (client) {
    const row = await client.deliveryRoute.findUnique({ where: { id } });
    if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "La ruta de efectividad no existe." });
    assertRecordOwner(row.createdByUserId, actorRole, actorUserId, "la ruta de efectividad");
    let otherToRestore: {
      id: number;
      data: { capacity: number; unitCapacity: number | null; capacityGroupId: string | null; capacityPct: number | null };
    } | null = null;
    if (row.capacityGroupId) {
      const other = await client.deliveryRoute.findFirst({ where: { capacityGroupId: row.capacityGroupId, id: { not: id } } });
      if (other) {
        assertRecordOwner(other.createdByUserId, actorRole, actorUserId, "la ruta vinculada");
        if ((row.driverCount > 0 || row.assistantCount > 0) && other.driverCount === 0 && other.assistantCount === 0) {
          throw new Error("Elimina primero la ruta secundaria para conservar el personal de la unidad.");
        }
        otherToRestore = {
          id: other.id,
          data: {
            capacity: other.capacity,
            unitCapacity: other.unitCapacity,
            capacityGroupId: other.capacityGroupId,
            capacityPct: other.capacityPct,
          },
        };
        const capacity = row.unitCapacity ?? other.unitCapacity ?? row.capacity + other.capacity;
        await client.deliveryRoute.update({
          where: { id: other.id },
          data: { capacity, unitCapacity: capacity, capacityGroupId: null, capacityPct: safeDivide(other.invoicedPresale, capacity) },
        });
      }
    }
    try {
      previous = await client.deliveryRoute.delete({ where: { id } });
    } catch (deleteError) {
      if (otherToRestore) {
        await client.deliveryRoute.update({ where: { id: otherToRestore.id }, data: otherToRestore.data }).catch(() => {});
      }
      throw deleteError;
    }
  }
  else {
    const index = memoryDeliveryRoutes.findIndex((row) => row.id === id);
    if (index < 0) throw new TRPCError({ code: "NOT_FOUND", message: "La ruta de efectividad no existe." });
    assertRecordOwner(memoryDeliveryRoutes[index].createdByUserId, actorRole, actorUserId, "la ruta de efectividad");
    [previous] = memoryDeliveryRoutes.splice(index, 1);
  }
  await addAuditLog({ userId: actorUserId ?? null, userName: actorName, userRole: actorRole, action: "Eliminó ruta de efectividad", entityType: "Efectividad de entrega", entityId: String(id), previousValue: JSON.stringify(previous), newValue: null, reason: "Corrección de digitación" });
  return { success: true };
}

export async function listAuditLogs(filter?: { userId?: number }) {
  const db = await getDb();
  if (db) {
    try {
      return await db.auditLog.findMany({
        where: filter?.userId !== undefined ? { userId: filter.userId } : undefined,
        orderBy: { id: "desc" },
        take: 100,
      });
    } catch (err) {
      console.warn("[Database] listAuditLogs failed:", err);
      throw new Error("No se pudo consultar la auditoría en NeonDB.");
    }
  }
  return memoryAuditLogs.filter((row) => filter?.userId === undefined || row.userId === filter.userId);
}

export async function getReportData(
  input: { modules: Array<"attendance" | "hino" | "delivery" | "plans" | "audit" | "employees" | "catalogs" | "parameters">; fromDate: string; toDate: string },
  ownerScope?: { userId: number; role: string }
) {
  const isScoped = ownerScope !== undefined && ownerScope.role !== "admin";
  const ownerUserId = isScoped ? ownerScope.userId : undefined;
  const selected = new Set(input.modules);
  const result: Record<string, unknown[]> = {};
  const jobs: Promise<void>[] = [];
  async function collect(key: string, fetchPage: (skip: number) => Promise<unknown[]>) {
    const all: unknown[] = [];
    for (let skip = 0; ; skip += 1000) {
      const page = await fetchPage(skip);
      all.push(...page);
      if (page.length < 1000) break;
    }
    result[key] = all;
  }
  const page = { fromDate: input.fromDate, toDate: input.toDate, createdByUserId: ownerUserId, take: 1000 };
  if (selected.has("attendance")) jobs.push(collect("attendance", (skip) => listAttendance({ ...page, skip })));
  if (selected.has("hino")) jobs.push(collect("hino", (skip) => listHinoTrips({ ...page, skip })));
  if (selected.has("delivery")) jobs.push(collect("delivery", (skip) => listDeliveryRoutes({ ...page, skip })));
  if (selected.has("plans")) jobs.push((async () => {
    if (isScoped) { result.plans = []; return; }
    const client = await getDb();
    if (!client) { result.plans = memoryDeliveryPlans.filter((row) => row.date >= input.fromDate && row.date <= input.toDate); return; }
    result.plans = await client.deliveryPlan.findMany({ where: { date: { gte: input.fromDate, lte: input.toDate } }, include: { assignments: true }, orderBy: [{ date: "desc" }, { center: "asc" }] });
  })());
  if (selected.has("audit")) jobs.push((async () => {
    const client = await getDb();
    if (!client) {
      result.audit = memoryAuditLogs.filter((row) => (ownerUserId === undefined || row.userId === ownerUserId) && row.createdAt.toISOString().slice(0, 10) >= input.fromDate && row.createdAt.toISOString().slice(0, 10) <= input.toDate);
      return;
    }
    result.audit = await client.auditLog.findMany({
      where: {
        ...(ownerUserId !== undefined ? { userId: ownerUserId } : {}),
        createdAt: { gte: new Date(`${input.fromDate}T06:00:00.000Z`), lte: new Date(new Date(`${input.toDate}T06:00:00.000Z`).getTime() + 86400000 - 1) },
      },
      orderBy: { createdAt: "desc" },
    });
  })());
  const range = { gte: new Date(`${input.fromDate}T06:00:00.000Z`), lte: new Date(new Date(`${input.toDate}T06:00:00.000Z`).getTime() + 86400000 - 1) };
  if (selected.has("employees") || selected.has("catalogs") || selected.has("parameters")) jobs.push((async () => {
    const client = await getDb();
    if (!client) return;
    if (selected.has("employees")) result.employees = await client.employee.findMany({ where: { createdAt: range }, orderBy: { createdAt: "desc" } });
    if (selected.has("catalogs")) result.catalogs = await client.catalogEntry.findMany({ where: { updatedAt: range }, orderBy: { updatedAt: "desc" } });
    if (selected.has("parameters")) result.parameters = await client.parameter.findMany({ where: { updatedAt: range }, orderBy: { updatedAt: "desc" } });
  })());
  await Promise.all(jobs);
  return result;
}

export async function addAuditLog(entry: {
  userId?: number | null;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string;
  previousValue: string | null;
  newValue: string | null;
  reason: string | null;
}) {
  const db = await getDb();
  if (db) {
    try {
      await db.auditLog.create({ data: { ...entry, userId: entry.userId ?? null } });
      return;
    } catch (err) {
      console.error("[Database] CRITICAL: addAuditLog failed:", err instanceof Error ? err.message : "unknown");
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "No se pudo registrar la auditoría." });
    }
  }
  assertMemoryFallbackAllowed();
  memoryAuditLogs.unshift({
    id: memoryAuditLogs.length + 1,
    userId: entry.userId ?? null,
    ...entry,
    createdAt: new Date(),
  } as (typeof memoryAuditLogs)[number]);
}
