ALTER TABLE "delivery_routes"
  ADD COLUMN "overtimeMinutes" INTEGER NOT NULL DEFAULT 0;

UPDATE "delivery_routes"
SET "overtimeMinutes" = GREATEST(
  0,
  COALESCE("totalMinutes", 0) - COALESCE(
    (SELECT "value"::INTEGER FROM "parameters" WHERE "key" = 'jornada_base_minutos'),
    540
  )
)
WHERE "assistantCount" > 0;
