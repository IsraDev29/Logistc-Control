import { readFileSync } from "node:fs";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/index.js";
import { calculateDeliveryRoute, DEFAULT_FORMULA_PARAMS } from "../shared/formulas.ts";

const source = JSON.parse(readFileSync("/tmp/logistics-delivery-import.json", "utf8"));
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL no está configurada.");
const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });
try {
  const rows = source.map(({ sourceRow, cached, profitabilityStatus, ...input }) => {
    const computed = calculateDeliveryRoute(input, DEFAULT_FORMULA_PARAMS);
    const data = { ...computed, ...input, clientSyncId: `excel-efectividad-info-${sourceRow}`, profitabilityStatus: profitabilityStatus ?? computed.profitabilityStatus };
    for (const [key, value] of Object.entries(cached)) {
      if (value !== null) data[key] = key === "totalMinutes" || key === "timePerDeliveryMinutes" ? Math.round(value * 1440) : value;
    }
    data.overtimeMinutes = Math.round(data.overtimeCost / DEFAULT_FORMULA_PARAMS.routeOvertimeHourlyRate * 60);
    const { externalFreightCost, ...record } = data;
    return record;
  });
  const before = await db.deliveryRoute.count();
  let inserted = 0;
  for (let i = 0; i < rows.length; i += 100) {
    const result = await db.deliveryRoute.createMany({ data: rows.slice(i, i + 100), skipDuplicates: true });
    inserted += result.count;
  }
  const imported = await db.deliveryRoute.count({ where: { clientSyncId: { startsWith: "excel-efectividad-info-" } } });
  console.log(JSON.stringify({ sourceRows: rows.length, before, inserted, imported, after: await db.deliveryRoute.count(), sharedPairs: new Set(rows.map(r => r.capacityGroupId).filter(Boolean)).size }));
} finally { await db.$disconnect(); }
