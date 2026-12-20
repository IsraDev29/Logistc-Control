ALTER TABLE "attendance_records" ADD COLUMN "createdByUserId" INTEGER;
CREATE INDEX "attendance_records_createdByUserId_date_idx" ON "attendance_records"("createdByUserId", "date");

ALTER TABLE "hino_trips"
  ADD COLUMN "createdByUserId" INTEGER,
  ADD COLUMN "createdBy" VARCHAR(120) DEFAULT 'Sistema',
  ADD COLUMN "updatedBy" VARCHAR(120) DEFAULT 'Sistema';
CREATE INDEX "hino_trips_createdByUserId_date_idx" ON "hino_trips"("createdByUserId", "date");

ALTER TABLE "delivery_routes"
  ADD COLUMN "createdByUserId" INTEGER,
  ADD COLUMN "createdBy" VARCHAR(120) DEFAULT 'Sistema',
  ADD COLUMN "updatedBy" VARCHAR(120) DEFAULT 'Sistema';
CREATE INDEX "delivery_routes_createdByUserId_date_idx" ON "delivery_routes"("createdByUserId", "date");

ALTER TABLE "audit_logs" ADD COLUMN "userId" INTEGER;
CREATE INDEX "audit_logs_userId_createdAt_idx" ON "audit_logs"("userId", "createdAt");
