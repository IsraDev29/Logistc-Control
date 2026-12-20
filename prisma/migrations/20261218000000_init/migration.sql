-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('admin', 'auditor', 'user');

-- CreateEnum
CREATE TYPE "center" AS ENUM ('ALMACEN', 'MANAGUA', 'ESTELI');

-- CreateEnum
CREATE TYPE "shift" AS ENUM ('DIURNO', 'NOCTURNO');

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "openId" VARCHAR(64) NOT NULL,
    "name" TEXT NOT NULL,
    "employeeCode" VARCHAR(64) NOT NULL,
    "email" VARCHAR(320),
    "loginMethod" VARCHAR(64) DEFAULT 'credentials',
    "teamRole" VARCHAR(64),
    "role" "user_role" NOT NULL DEFAULT 'user',
    "center" "center" NOT NULL DEFAULT 'MANAGUA',
    "jobTitle" VARCHAR(120) DEFAULT 'Auxiliar de Reparto',
    "shift" "shift" NOT NULL DEFAULT 'DIURNO',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSignedIn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "name" TEXT NOT NULL,
    "jobTitle" VARCHAR(120) NOT NULL DEFAULT 'Auxiliar de Reparto',
    "shift" "shift" NOT NULL DEFAULT 'DIURNO',
    "center" "center" NOT NULL DEFAULT 'MANAGUA',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parameters" (
    "id" SERIAL NOT NULL,
    "key" VARCHAR(80) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "unit" VARCHAR(40) NOT NULL DEFAULT '',
    "scope" VARCHAR(80) NOT NULL DEFAULT 'General',
    "description" TEXT,
    "updatedBy" VARCHAR(120) DEFAULT 'Sistema',
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "parameters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_records" (
    "id" SERIAL NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "employeeCode" VARCHAR(64) NOT NULL,
    "employeeName" TEXT NOT NULL,
    "jobTitle" VARCHAR(120) NOT NULL DEFAULT 'Auxiliar de Reparto',
    "center" "center" NOT NULL DEFAULT 'MANAGUA',
    "shift" "shift" NOT NULL DEFAULT 'DIURNO',
    "date" VARCHAR(10) NOT NULL,
    "entryTime" VARCHAR(5),
    "exitTime" VARCHAR(5),
    "workedMinutes" INTEGER,
    "baseMinutes" INTEGER NOT NULL DEFAULT 540,
    "overtimeMinutes" INTEGER NOT NULL DEFAULT 0,
    "breakfastAllowance" BOOLEAN NOT NULL DEFAULT false,
    "dinnerAllowance" BOOLEAN NOT NULL DEFAULT false,
    "overtimeCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" VARCHAR(24) NOT NULL DEFAULT 'EN_CURSO',
    "observations" TEXT,
    "clientSyncId" VARCHAR(80),
    "createdBy" VARCHAR(120) DEFAULT 'Sistema',
    "updatedBy" VARCHAR(120) DEFAULT 'Sistema',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hino_trips" (
    "id" SERIAL NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "month" VARCHAR(20) NOT NULL,
    "unitType" VARCHAR(20) NOT NULL,
    "destination" VARCHAR(120) NOT NULL,
    "km" DOUBLE PRECISION NOT NULL,
    "cpk" DOUBLE PRECISION NOT NULL,
    "gallons" DOUBLE PRECISION NOT NULL,
    "liters" DOUBLE PRECISION NOT NULL,
    "management" VARCHAR(60) NOT NULL,
    "carrierName" VARCHAR(120) NOT NULL,
    "projectedLiters" DOUBLE PRECISION NOT NULL,
    "executedLiters" DOUBLE PRECISION NOT NULL,
    "projectedFuelCost" DOUBLE PRECISION NOT NULL,
    "executedFuelCost" DOUBLE PRECISION NOT NULL,
    "projectedFreightCost" DOUBLE PRECISION NOT NULL,
    "executedFreightCost" DOUBLE PRECISION NOT NULL,
    "totalProjected" DOUBLE PRECISION NOT NULL,
    "totalExecuted" DOUBLE PRECISION NOT NULL,
    "savings" DOUBLE PRECISION NOT NULL,
    "invoiceNumber" VARCHAR(40) DEFAULT 'N/A',
    "status" VARCHAR(20) NOT NULL DEFAULT 'EJECUTADO',
    "account" VARCHAR(20) NOT NULL,
    "cd" VARCHAR(20) NOT NULL,
    "observations" TEXT,
    "clientSyncId" VARCHAR(80),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hino_trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_routes" (
    "id" SERIAL NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "week" INTEGER NOT NULL,
    "cd" VARCHAR(24) NOT NULL,
    "deliveryGroup" VARCHAR(60) NOT NULL,
    "driverCount" INTEGER NOT NULL DEFAULT 1,
    "assistantCount" INTEGER NOT NULL DEFAULT 2,
    "truckType" VARCHAR(20) NOT NULL,
    "capacity" DOUBLE PRECISION NOT NULL,
    "hhRoute" VARCHAR(30) NOT NULL,
    "channel" VARCHAR(30) NOT NULL,
    "invoicedPresale" DOUBLE PRECISION NOT NULL,
    "presaleCode" VARCHAR(30) NOT NULL,
    "destination" VARCHAR(120) NOT NULL,
    "clientsCount" INTEGER NOT NULL,
    "routeStart" VARCHAR(5),
    "routeEnd" VARCHAR(5),
    "totalMinutes" INTEGER,
    "km" DOUBLE PRECISION NOT NULL,
    "cpkFreightCost" DOUBLE PRECISION NOT NULL,
    "litersPerKm" DOUBLE PRECISION NOT NULL,
    "fuelCostPerKm" DOUBLE PRECISION NOT NULL,
    "returnAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "returnReasonCode" VARCHAR(16) NOT NULL DEFAULT 'OK',
    "returnConcept" VARCHAR(120) NOT NULL DEFAULT 'Entrega Exitosa',
    "returnArea" VARCHAR(40) NOT NULL DEFAULT 'Entregas Exitosas',
    "completeDeliveries" INTEGER NOT NULL,
    "deliveryEffectiveness" DOUBLE PRECISION,
    "capacityPct" DOUBLE PRECISION,
    "otif" DOUBLE PRECISION,
    "baseSalary" DOUBLE PRECISION NOT NULL,
    "breakfastAllowance" DOUBLE PRECISION NOT NULL,
    "dinnerAllowance" DOUBLE PRECISION NOT NULL,
    "overtimeCost" DOUBLE PRECISION NOT NULL,
    "totalRouteCost" DOUBLE PRECISION NOT NULL,
    "costPerDelivery" DOUBLE PRECISION,
    "costPerKm" DOUBLE PRECISION,
    "revenuePerKm" DOUBLE PRECISION,
    "profitabilityPerKm" DOUBLE PRECISION,
    "profitabilityStatus" VARCHAR(40),
    "timePerDeliveryMinutes" DOUBLE PRECISION,
    "boxesDispatched" DOUBLE PRECISION,
    "costPerBoxSent" DOUBLE PRECISION,
    "clientSyncId" VARCHAR(80),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" SERIAL NOT NULL,
    "userName" VARCHAR(120) NOT NULL,
    "userRole" VARCHAR(24) NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "entityType" VARCHAR(40) NOT NULL,
    "entityId" VARCHAR(64) NOT NULL,
    "previousValue" TEXT,
    "newValue" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_openId_key" ON "users"("openId");

-- CreateIndex
CREATE UNIQUE INDEX "employees_center_code_idx" ON "employees"("center", "code");

-- CreateIndex
CREATE UNIQUE INDEX "parameters_key_key" ON "parameters"("key");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_records_clientSyncId_key" ON "attendance_records"("clientSyncId");

-- CreateIndex
CREATE UNIQUE INDEX "hino_trips_clientSyncId_key" ON "hino_trips"("clientSyncId");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_routes_clientSyncId_key" ON "delivery_routes"("clientSyncId");

