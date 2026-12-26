-- CreateEnum
CREATE TYPE "GroupEvent" AS ENUM ('CREATED', 'ADDED', 'REMOVED', 'LEFT', 'NAMED', 'PHOTO');

-- AlterEnum
ALTER TYPE "MessageKind" ADD VALUE 'EVENT';

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "isGroup" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "name" TEXT,
ADD COLUMN     "photoId" TEXT;

-- AlterTable
ALTER TABLE "ConversationMember" ADD COLUMN     "seat" SERIAL NOT NULL;

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "event" "GroupEvent",
ADD COLUMN     "targetId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_photoId_key" ON "Conversation"("photoId");

-- CreateIndex
CREATE INDEX "Message_targetId_idx" ON "Message"("targetId");

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

