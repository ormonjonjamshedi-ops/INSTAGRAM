-- CreateTable
CREATE TABLE "Ad" (
    "postId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ad_pkey" PRIMARY KEY ("postId")
);

-- CreateIndex
CREATE INDEX "Ad_endsAt_idx" ON "Ad"("endsAt");

-- AddForeignKey
ALTER TABLE "Ad" ADD CONSTRAINT "Ad_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
