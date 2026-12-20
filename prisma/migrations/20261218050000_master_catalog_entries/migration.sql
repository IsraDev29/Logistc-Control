CREATE TYPE "catalog_category" AS ENUM ('unit', 'destination', 'return_reason', 'management_account');

CREATE TABLE "catalog_entries" (
  "id" SERIAL NOT NULL,
  "category" "catalog_category" NOT NULL,
  "code" VARCHAR(64) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "city" VARCHAR(80),
  "account" VARCHAR(40),
  "numericValue" DOUBLE PRECISION,
  "description" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "catalog_entries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "catalog_entries_category_code_key" ON "catalog_entries"("category", "code");
