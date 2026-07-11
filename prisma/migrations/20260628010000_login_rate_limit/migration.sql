CREATE TABLE "AdminLoginAttempt" (
  "identifierHash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "blockedUntil" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AdminLoginAttempt_pkey" PRIMARY KEY ("identifierHash")
);
