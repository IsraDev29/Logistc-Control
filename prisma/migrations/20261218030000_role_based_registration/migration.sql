ALTER TABLE "email_verifications"
  ALTER COLUMN "employeeId" DROP NOT NULL,
  ADD COLUMN "userId" INTEGER;

CREATE UNIQUE INDEX "email_verifications_userId_email_key"
  ON "email_verifications"("userId", "email");
