-- AlterTable
ALTER TABLE "ConversationMember" ADD COLUMN     "clearedUpTo" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "isMuted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "isForwarded" BOOLEAN NOT NULL DEFAULT false;
