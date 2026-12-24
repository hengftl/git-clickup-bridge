-- CreateEnum
CREATE TYPE "AIKeyProvider" AS ENUM ('GEMINI', 'OPENAI');

-- CreateTable
CREATE TABLE "UserAIKey" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "AIKeyProvider" NOT NULL,
    "encryptedKey" TEXT NOT NULL,
    "lastFour" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "lastErrorAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserAIKey_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserAIKey_userId_provider_key" ON "UserAIKey"("userId", "provider");

-- AddForeignKey
ALTER TABLE "UserAIKey" ADD CONSTRAINT "UserAIKey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
