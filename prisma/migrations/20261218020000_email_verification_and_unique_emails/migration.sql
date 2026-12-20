ALTER TABLE "users"
  ADD COLUMN "emailVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "googleSub" VARCHAR(255);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_googleSub_key" ON "users"("googleSub");

CREATE TABLE "email_verifications" (
  "id" SERIAL NOT NULL,
  "employeeId" INTEGER NOT NULL,
  "email" VARCHAR(320) NOT NULL,
  "codeHash" VARCHAR(64) NOT NULL,
  "googleSub" VARCHAR(255),
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "email_verifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "email_verifications_employeeId_email_key"
  ON "email_verifications"("employeeId", "email");
