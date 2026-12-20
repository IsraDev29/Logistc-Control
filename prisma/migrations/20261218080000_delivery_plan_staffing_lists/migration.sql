ALTER TABLE "delivery_plans"
  ADD COLUMN "rotators" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "vacationCoverage" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
