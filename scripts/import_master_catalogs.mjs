import { readFileSync } from "node:fs";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/index.js";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL no está configurada.");
const rows = JSON.parse(readFileSync("/tmp/logistics-master-catalogs.json", "utf8"));
const categories = ["unit", "destination", "return_reason", "management_account"];
if (!Array.isArray(rows) || rows.some((row) => !categories.includes(row.category))) {
  throw new Error("El archivo contiene categorías inesperadas.");
}
const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });
try {
  const before = await db.catalogEntry.groupBy({ by: ["category"], _count: true });
  let inserted = 0;
  for (let i = 0; i < rows.length; i += 100) {
    const result = await db.catalogEntry.createMany({ data: rows.slice(i, i + 100), skipDuplicates: true });
    inserted += result.count;
  }
  const after = await db.catalogEntry.groupBy({ by: ["category"], _count: true });
  console.log(JSON.stringify({ source: rows.length, inserted, before, after }));
} finally {
  await db.$disconnect();
}
