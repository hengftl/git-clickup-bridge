-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AIKeyProvider" ADD VALUE 'CLAUDE';
ALTER TYPE "AIKeyProvider" ADD VALUE 'QWEN';

-- AlterTable
ALTER TABLE "Commit" ADD COLUMN     "awaitingKeyBranch" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "trialCommitsUsed" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "UserAIKey" ADD COLUMN     "baseURL" TEXT;
