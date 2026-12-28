-- Preguntas base para Metabase. Los alias coinciden con los encabezados
-- y el orden de columnas del reporte anterior de SIGOL · DIANA.
-- Ajusta el intervalo en Metabase. No incluye credenciales.

-- Asistencia
SELECT
  "date" AS "Fecha",
  "exitDate" AS "Fecha de salida",
  "employeeName" AS "Colaborador",
  "employeeCode" AS "Código",
  "center" AS "Sede",
  "shift" AS "Turno",
  "entryTime" AS "Entrada",
  "exitTime" AS "Salida",
  "workedMinutes" AS "Minutos laborados",
  "overtimeMinutes" AS "Minutos extra",
  "overtimeCost" AS "Costo horas extra",
  "breakfastAllowance" AS "Desayuno",
  "dinnerAllowance" AS "Cena",
  "status" AS "Estado"
FROM attendance_records
ORDER BY "date" DESC, "employeeName" ASC;

-- Hino-Flete
SELECT
  "date" AS "Fecha",
  "month" AS "month",
  "cd" AS "Ciudad",
  "account" AS "Cuenta",
  "unitType" AS "Unidad",
  "destination" AS "Destino",
  "carrierName" AS "Transportista",
  "km" AS "Kilómetros",
  "projectedLiters" AS "Litros proyectados",
  "executedLiters" AS "Litros ejecutados",
  "projectedFuelCost" AS "Combustible proyectado",
  "executedFuelCost" AS "Combustible ejecutado",
  "totalProjected" AS "totalProjected",
  "totalExecuted" AS "totalExecuted",
  "savings" AS "savings",
  "status" AS "Estado"
FROM hino_trips
ORDER BY "date" DESC;

-- Efectividad de entrega
SELECT
  "date" AS "Fecha",
  "cd" AS "Ciudad",
  "deliveryGroup" AS "Grupo",
  "channel" AS "channel",
  "hhRoute" AS "Ruta",
  "destination" AS "Destino",
  "km" AS "Kilómetros",
  "totalMinutes" AS "totalMinutes",
  "litersPerKm" AS "litersPerKm",
  "cpkFreightCost" AS "cpkFreightCost",
  "clientsCount" AS "Clientes",
  "completeDeliveries" AS "Entregas completas",
  "deliveryEffectiveness" AS "Efectividad",
  "returnAmount" AS "returnAmount",
  "overtimeMinutes" AS "Minutos extra",
  "totalRouteCost" AS "totalRouteCost"
FROM delivery_routes
ORDER BY "date" DESC;

-- Planes de reparto (solo administrador)
SELECT
  "date" AS "Fecha",
  "center" AS "Sede",
  "rotators" AS "rotators",
  "vacationCoverage" AS "vacationCoverage",
  "publishedAt" AS "publishedAt"
FROM delivery_plans
ORDER BY "date" DESC, "center" ASC;

-- Auditoría
SELECT
  "createdAt" AS "Fecha de creación",
  "userName" AS "Usuario",
  "userRole" AS "userRole",
  "action" AS "Acción",
  "entityType" AS "entityType",
  "entityId" AS "entityId",
  "reason" AS "reason"
FROM audit_logs
ORDER BY "createdAt" DESC;

-- Personal creado
SELECT
  "createdAt" AS "Fecha de creación",
  "name" AS "name",
  "code" AS "code",
  "center" AS "Sede",
  "jobTitle" AS "jobTitle",
  "shift" AS "Turno",
  "isActive" AS "isActive"
FROM employees
ORDER BY "createdAt" DESC;

-- Catálogos modificados
SELECT
  "updatedAt" AS "Fecha de modificación",
  "category" AS "category",
  "code" AS "code",
  "name" AS "name",
  "city" AS "city",
  "account" AS "Cuenta",
  "isActive" AS "isActive"
FROM catalog_entries
ORDER BY "updatedAt" DESC;

-- Parámetros modificados
SELECT
  "updatedAt" AS "Fecha de modificación",
  "key" AS "key",
  "name" AS "name",
  "value" AS "value",
  "unit" AS "unit",
  "scope" AS "scope"
FROM parameters
ORDER BY "updatedAt" DESC;
