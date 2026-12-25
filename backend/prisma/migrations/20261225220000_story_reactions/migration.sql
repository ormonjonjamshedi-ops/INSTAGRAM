-- AlterEnum
ALTER TYPE "MessageKind" ADD VALUE 'STORY';

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "storyId" TEXT;

-- AlterTable
ALTER TABLE "StoryView" ADD COLUMN     "likedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Message_storyId_idx" ON "Message"("storyId");

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE SET NULL ON UPDATE CASCADE;

