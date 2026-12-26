-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "onceKind" "MediaKind";

-- CreateTable
CREATE TABLE "OnceView" (
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "openId" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OnceView_pkey" PRIMARY KEY ("messageId","userId")
);

-- CreateIndex
CREATE INDEX "OnceView_userId_idx" ON "OnceView"("userId");

-- AddForeignKey
ALTER TABLE "OnceView" ADD CONSTRAINT "OnceView_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnceView" ADD CONSTRAINT "OnceView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
