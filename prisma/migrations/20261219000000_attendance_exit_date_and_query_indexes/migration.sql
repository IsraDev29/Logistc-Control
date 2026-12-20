ALTER TABLE "attendance_records" ADD COLUMN "exitDate" VARCHAR(10);

CREATE INDEX "attendance_records_employeeCode_center_date_idx" ON "attendance_records"("employeeCode", "center", "date");
CREATE INDEX "attendance_records_date_center_idx" ON "attendance_records"("date", "center");
CREATE INDEX "hino_trips_date_cd_idx" ON "hino_trips"("date", "cd");
CREATE INDEX "hino_trips_carrierName_idx" ON "hino_trips"("carrierName");
CREATE INDEX "delivery_routes_date_cd_idx" ON "delivery_routes"("date", "cd");
CREATE INDEX "delivery_routes_destination_idx" ON "delivery_routes"("destination");
