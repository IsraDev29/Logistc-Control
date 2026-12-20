ALTER TABLE "delivery_plan_assignments"
  ADD COLUMN "assistants" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "delivery_plan_assignments"
SET "assistants" = ARRAY_REMOVE(
  ARRAY["assistantOne"::TEXT, "assistantTwo"::TEXT],
  ''::TEXT
);

ALTER TABLE "delivery_plan_assignments"
  DROP COLUMN "assistantOne",
  DROP COLUMN "assistantTwo";
