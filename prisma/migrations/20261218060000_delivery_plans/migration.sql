CREATE TABLE "delivery_plans" (
  "id" SERIAL NOT NULL,
  "date" VARCHAR(10) NOT NULL,
  "center" "center" NOT NULL,
  "createdBy" VARCHAR(120) NOT NULL,
  "updatedBy" VARCHAR(120) NOT NULL,
  "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "delivery_plans_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "delivery_plan_assignments" (
  "id" SERIAL NOT NULL,
  "planId" INTEGER NOT NULL,
  "channel" VARCHAR(30) NOT NULL,
  "presaleCode" VARCHAR(40) NOT NULL,
  "handheldCode" VARCHAR(40) NOT NULL,
  "driverName" VARCHAR(120) NOT NULL,
  "assistantOne" VARCHAR(120) NOT NULL DEFAULT '',
  "assistantTwo" VARCHAR(120) NOT NULL DEFAULT '',
  "clientCount" INTEGER NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "destination" VARCHAR(180) NOT NULL,
  CONSTRAINT "delivery_plan_assignments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "delivery_plans_date_center_key" ON "delivery_plans"("date", "center");
CREATE INDEX "delivery_plan_assignments_plan_channel_idx" ON "delivery_plan_assignments"("planId", "channel");
ALTER TABLE "delivery_plan_assignments" ADD CONSTRAINT "delivery_plan_assignments_planId_fkey" FOREIGN KEY ("planId") REFERENCES "delivery_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
