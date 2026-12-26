-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('TJS', 'RUB', 'USD');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isSeller" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Product" (
    "postId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "currency" "Currency" NOT NULL,
    "soldAt" TIMESTAMP(3),

    CONSTRAINT "Product_pkey" PRIMARY KEY ("postId")
);

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

