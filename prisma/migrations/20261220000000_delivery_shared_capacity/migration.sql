ALTER TABLE "delivery_routes" ADD COLUMN "unitCapacity" DOUBLE PRECISION, ADD COLUMN "capacityGroupId" VARCHAR(80);
CREATE INDEX "delivery_routes_capacityGroupId_idx" ON "delivery_routes"("capacityGroupId");
