import {
  boolean,
  doublePrecision,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["admin", "auditor", "user"]);
export const centerEnum = pgEnum("center", ["ALMACEN", "MANAGUA", "ESTELI"]);
export const shiftEnum = pgEnum("shift", ["DIURNO", "NOCTURNO"]);

/**
 * Usuarios del sistema con 3 roles: admin, auditor, user (usuario común).
 * Autenticación por nombre de colaborador + código de trabajador.
 */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name").notNull(),
  employeeCode: varchar("employeeCode", { length: 64 }).notNull(),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }).default("credentials"),
  teamRole: varchar("teamRole", { length: 64 }),
  role: userRoleEnum("role").default("user").notNull(),
  center: centerEnum("center").default("MANAGUA").notNull(),
  jobTitle: varchar("jobTitle", { length: 120 }).default("Auxiliar de Reparto"),
  shift: shiftEnum("shift").default("DIURNO").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Catálogo de colaboradores (resuelve colisiones de código entre centros).
 */
export const employees = pgTable(
  "employees",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 64 }).notNull(),
    name: text("name").notNull(),
    jobTitle: varchar("jobTitle", { length: 120 }).default("Auxiliar de Reparto").notNull(),
    shift: shiftEnum("shift").default("DIURNO").notNull(),
    center: centerEnum("center").default("MANAGUA").notNull(),
    isActive: boolean("isActive").default(true).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("employees_center_code_idx").on(table.center, table.code)]
);

export type Employee = typeof employees.$inferSelect;
export type InsertEmployee = typeof employees.$inferInsert;

/**
 * Parámetros de negocio configurables (tarifas, rendimientos, límites horarios).
 */
export const parameters = pgTable("parameters", {
  id: serial("id").primaryKey(),
  key: varchar("key", { length: 80 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  value: doublePrecision("value").notNull(),
  unit: varchar("unit", { length: 40 }).default("").notNull(),
  scope: varchar("scope", { length: 80 }).default("General").notNull(),
  description: text("description"),
  updatedBy: varchar("updatedBy", { length: 120 }).default("Sistema"),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type Parameter = typeof parameters.$inferSelect;

/**
 * Registros diarios de asistencia (sincronizables offline con clientSyncId).
 */
export const attendanceRecords = pgTable("attendance_records", {
  id: serial("id").primaryKey(),
  employeeId: integer("employeeId").notNull(),
  employeeCode: varchar("employeeCode", { length: 64 }).notNull(),
  employeeName: text("employeeName").notNull(),
  jobTitle: varchar("jobTitle", { length: 120 }).default("Auxiliar de Reparto").notNull(),
  center: centerEnum("center").default("MANAGUA").notNull(),
  shift: shiftEnum("shift").default("DIURNO").notNull(),
  date: varchar("date", { length: 10 }).notNull(),
  entryTime: varchar("entryTime", { length: 5 }),
  exitTime: varchar("exitTime", { length: 5 }),
  workedMinutes: integer("workedMinutes"),
  baseMinutes: integer("baseMinutes").default(540).notNull(),
  overtimeMinutes: integer("overtimeMinutes").default(0).notNull(),
  breakfastAllowance: boolean("breakfastAllowance").default(false).notNull(),
  dinnerAllowance: boolean("dinnerAllowance").default(false).notNull(),
  overtimeCost: doublePrecision("overtimeCost").default(0).notNull(),
  status: varchar("status", { length: 24 }).default("EN_CURSO").notNull(),
  observations: text("observations"),
  clientSyncId: varchar("clientSyncId", { length: 80 }).unique(),
  createdBy: varchar("createdBy", { length: 120 }).default("Sistema"),
  updatedBy: varchar("updatedBy", { length: 120 }).default("Sistema"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export type AttendanceRecord = typeof attendanceRecords.$inferSelect;

/**
 * Viajes de distribución Hino-Flete.
 */
export const hinoTrips = pgTable("hino_trips", {
  id: serial("id").primaryKey(),
  date: varchar("date", { length: 10 }).notNull(),
  month: varchar("month", { length: 20 }).notNull(),
  unitType: varchar("unitType", { length: 20 }).notNull(),
  destination: varchar("destination", { length: 120 }).notNull(),
  km: doublePrecision("km").notNull(),
  cpk: doublePrecision("cpk").notNull(),
  gallons: doublePrecision("gallons").notNull(),
  liters: doublePrecision("liters").notNull(),
  management: varchar("management", { length: 60 }).notNull(),
  carrierName: varchar("carrierName", { length: 120 }).notNull(),
  projectedLiters: doublePrecision("projectedLiters").notNull(),
  executedLiters: doublePrecision("executedLiters").notNull(),
  projectedFuelCost: doublePrecision("projectedFuelCost").notNull(),
  executedFuelCost: doublePrecision("executedFuelCost").notNull(),
  projectedFreightCost: doublePrecision("projectedFreightCost").notNull(),
  executedFreightCost: doublePrecision("executedFreightCost").notNull(),
  totalProjected: doublePrecision("totalProjected").notNull(),
  totalExecuted: doublePrecision("totalExecuted").notNull(),
  savings: doublePrecision("savings").notNull(),
  invoiceNumber: varchar("invoiceNumber", { length: 40 }).default("N/A"),
  status: varchar("status", { length: 20 }).default("EJECUTADO").notNull(),
  account: varchar("account", { length: 20 }).notNull(),
  cd: varchar("cd", { length: 20 }).notNull(),
  observations: text("observations"),
  clientSyncId: varchar("clientSyncId", { length: 80 }).unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type HinoTrip = typeof hinoTrips.$inferSelect;

/**
 * Rutas de efectividad de entrega y rentabilidad.
 */
export const deliveryRoutes = pgTable("delivery_routes", {
  id: serial("id").primaryKey(),
  date: varchar("date", { length: 10 }).notNull(),
  week: integer("week").notNull(),
  cd: varchar("cd", { length: 24 }).notNull(),
  deliveryGroup: varchar("deliveryGroup", { length: 60 }).notNull(),
  driverCount: integer("driverCount").default(1).notNull(),
  assistantCount: integer("assistantCount").default(2).notNull(),
  truckType: varchar("truckType", { length: 20 }).notNull(),
  capacity: doublePrecision("capacity").notNull(),
  hhRoute: varchar("hhRoute", { length: 30 }).notNull(),
  channel: varchar("channel", { length: 30 }).notNull(),
  invoicedPresale: doublePrecision("invoicedPresale").notNull(),
  presaleCode: varchar("presaleCode", { length: 30 }).notNull(),
  destination: varchar("destination", { length: 120 }).notNull(),
  clientsCount: integer("clientsCount").notNull(),
  routeStart: varchar("routeStart", { length: 5 }),
  routeEnd: varchar("routeEnd", { length: 5 }),
  totalMinutes: integer("totalMinutes"),
  km: doublePrecision("km").notNull(),
  cpkFreightCost: doublePrecision("cpkFreightCost").notNull(),
  litersPerKm: doublePrecision("litersPerKm").notNull(),
  fuelCostPerKm: doublePrecision("fuelCostPerKm").notNull(),
  returnAmount: doublePrecision("returnAmount").default(0).notNull(),
  returnReasonCode: varchar("returnReasonCode", { length: 16 }).default("OK").notNull(),
  returnConcept: varchar("returnConcept", { length: 120 }).default("Entrega Exitosa").notNull(),
  returnArea: varchar("returnArea", { length: 40 }).default("Entregas Exitosas").notNull(),
  completeDeliveries: integer("completeDeliveries").notNull(),
  deliveryEffectiveness: doublePrecision("deliveryEffectiveness"),
  capacityPct: doublePrecision("capacityPct"),
  otif: doublePrecision("otif"),
  baseSalary: doublePrecision("baseSalary").notNull(),
  breakfastAllowance: doublePrecision("breakfastAllowance").notNull(),
  dinnerAllowance: doublePrecision("dinnerAllowance").notNull(),
  overtimeCost: doublePrecision("overtimeCost").notNull(),
  totalRouteCost: doublePrecision("totalRouteCost").notNull(),
  costPerDelivery: doublePrecision("costPerDelivery"),
  costPerKm: doublePrecision("costPerKm"),
  revenuePerKm: doublePrecision("revenuePerKm"),
  profitabilityPerKm: doublePrecision("profitabilityPerKm"),
  profitabilityStatus: varchar("profitabilityStatus", { length: 40 }),
  timePerDeliveryMinutes: doublePrecision("timePerDeliveryMinutes"),
  boxesDispatched: doublePrecision("boxesDispatched"),
  costPerBoxSent: doublePrecision("costPerBoxSent"),
  clientSyncId: varchar("clientSyncId", { length: 80 }).unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type DeliveryRoute = typeof deliveryRoutes.$inferSelect;

/**
 * Bitácora de auditoría para trazabilidad de correcciones y cambios.
 */
export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  userName: varchar("userName", { length: 120 }).notNull(),
  userRole: varchar("userRole", { length: 24 }).notNull(),
  action: varchar("action", { length: 80 }).notNull(),
  entityType: varchar("entityType", { length: 40 }).notNull(),
  entityId: varchar("entityId", { length: 64 }).notNull(),
  previousValue: text("previousValue"),
  newValue: text("newValue"),
  reason: text("reason"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AuditLog = typeof auditLogs.$inferSelect;
