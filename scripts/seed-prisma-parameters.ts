import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const parameters = [
  ["jornada_base_minutos", "Jornada base (minutos)", 540, "min (9h)", "Asistencia · Rutas", "Jornada ordinaria diaria antes de horas extra"],
  ["tarifa_hora_extra", "Tarifa hora extra (Asistencia)", 47.08, "C$/h", "Asistencia", "Base: TOTAL/PROMEDIO × C$47.08"],
  ["tarifa_he_ruta", "Tarifa hora extra ruta (Auxiliares)", 84, "C$/h", "Efectividad", "Hora extra de auxiliares en ruta"],
  ["viatico_por_comida", "Viático desayuno / cena", 90, "C$", "Asistencia · Rutas", "Aplica si entrada <= 06:00 o salida >= 18:00"],
  ["salario_diario_ruta", "Salario diario ruta", 378, "C$/día", "Efectividad", "Salario base diario por integrante en ruta"],
  ["precio_litro", "Costo combustible por litro", 42.19, "C$/L", "Combustible", "Precio de referencia por litro"],
  ["rendimiento_hino_flete", "Rendimiento Hino-Flete", 15, "km/gal", "Hino-Flete", "Rendimiento estándar en hoja Hino-Flete"],
  ["rendimiento_efectividad", "Rendimiento Efectividad", 13, "km/gal", "Efectividad", "Rendimiento estándar en hoja Efectividad"],
  ["cpk_hino", "CPK HINO", 15.824, "C$/km", "Flota", "Costo por kilómetro camión Hino"],
  ["cpk_isuzu", "CPK ISUZU", 5.859, "C$/km", "Flota", "Costo por kilómetro camión Isuzu"],
  ["cpk_jac", "CPK JAC", 5.859, "C$/km", "Flota", "Costo por kilómetro camión JAC"],
  ["precio_promedio_caja", "Valor promedio por caja", 1600, "C$/caja", "Efectividad", "Base para despacho de cajas"],
] as const;

const prisma = new PrismaClient();
try {
  for (const [key, name, value, unit, scope, description] of parameters) {
    await prisma.parameter.upsert({
      where: { key },
      create: { key, name, value, unit, scope, description, updatedBy: "Sistema" },
      update: {},
    });
  }
  console.log(`Parámetros existentes conservados; ${parameters.length} claves comprobadas.`);
} finally {
  await prisma.$disconnect();
}
