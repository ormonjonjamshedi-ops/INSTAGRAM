-- CreateTable
CREATE TABLE "EmailCode" (
    "email" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "tries" INTEGER NOT NULL DEFAULT 0,
    "hourStart" TIMESTAMP(3) NOT NULL,
    "sentInHour" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "EmailCode_pkey" PRIMARY KEY ("email")
);
