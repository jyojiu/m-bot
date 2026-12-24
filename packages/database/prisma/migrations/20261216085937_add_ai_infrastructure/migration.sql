-- CreateEnum
CREATE TYPE "AIProvider" AS ENUM ('OPENAI', 'GOOGLE', 'ANTHROPIC', 'GROQ', 'DEEPSEEK', 'OPENROUTER', 'MISTRAL', 'OLLAMA', 'CUSTOM');

-- CreateEnum
CREATE TYPE "AIConfigurationStatus" AS ENUM ('PENDING_VALIDATION', 'ACTIVE', 'INVALID', 'DISABLED');

-- CreateEnum
CREATE TYPE "AIRequestStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'TIMEOUT', 'CANCELLED', 'RATE_LIMITED');

-- CreateEnum
CREATE TYPE "AIFeature" AS ENUM ('GENERAL_CHAT', 'TECHNICAL_ASSESSMENT', 'CODING_PRACTICE', 'CODE_REVIEW', 'DEBUGGING', 'LEARNING_ROADMAP', 'MOCK_INTERVIEW', 'CONCEPT_EXPLANATION', 'REVISION', 'RECOMMENDATION', 'CONNECTION_TEST');

-- CreateTable
CREATE TABLE "UserAIConfiguration" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "provider" "AIProvider" NOT NULL,
    "model" TEXT NOT NULL,
    "baseUrl" TEXT,
    "encryptedApiKey" TEXT,
    "encryptionIv" TEXT,
    "encryptionAuthTag" TEXT,
    "encryptionKeyVersion" INTEGER,
    "apiKeyLastFour" TEXT,
    "status" "AIConfigurationStatus" NOT NULL DEFAULT 'PENDING_VALIDATION',
    "temperature" DOUBLE PRECISION,
    "maxOutputTokens" INTEGER,
    "timeoutMs" INTEGER,
    "lastValidatedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserAIConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserAIPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "defaultConfigurationId" TEXT,
    "aiEnabled" BOOLEAN NOT NULL DEFAULT false,
    "contextSharingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "contextConsentAt" TIMESTAMP(3),
    "dailyRequestLimit" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserAIPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIUsageLog" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "configurationId" TEXT,
    "provider" "AIProvider" NOT NULL,
    "model" TEXT NOT NULL,
    "feature" "AIFeature" NOT NULL,
    "status" "AIRequestStatus" NOT NULL DEFAULT 'PENDING',
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "totalTokens" INTEGER,
    "latencyMs" INTEGER,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "errorCode" TEXT,
    "providerStatusCode" INTEGER,
    "finishReason" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIUsageLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserAIConfiguration_userId_status_idx" ON "UserAIConfiguration"("userId", "status");

-- CreateIndex
CREATE INDEX "UserAIConfiguration_provider_idx" ON "UserAIConfiguration"("provider");

-- CreateIndex
CREATE UNIQUE INDEX "UserAIConfiguration_userId_name_key" ON "UserAIConfiguration"("userId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "UserAIConfiguration_userId_id_key" ON "UserAIConfiguration"("userId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "UserAIPreference_userId_key" ON "UserAIPreference"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserAIPreference_userId_defaultConfigurationId_key" ON "UserAIPreference"("userId", "defaultConfigurationId");

-- CreateIndex
CREATE UNIQUE INDEX "AIUsageLog_requestId_key" ON "AIUsageLog"("requestId");

-- CreateIndex
CREATE INDEX "AIUsageLog_userId_createdAt_idx" ON "AIUsageLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AIUsageLog_configurationId_createdAt_idx" ON "AIUsageLog"("configurationId", "createdAt");

-- CreateIndex
CREATE INDEX "AIUsageLog_provider_createdAt_idx" ON "AIUsageLog"("provider", "createdAt");

-- CreateIndex
CREATE INDEX "AIUsageLog_feature_createdAt_idx" ON "AIUsageLog"("feature", "createdAt");

-- CreateIndex
CREATE INDEX "AIUsageLog_status_createdAt_idx" ON "AIUsageLog"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "UserAIConfiguration" ADD CONSTRAINT "UserAIConfiguration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserAIPreference" ADD CONSTRAINT "UserAIPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserAIPreference" ADD CONSTRAINT "UserAIPreference_userId_defaultConfigurationId_fkey" FOREIGN KEY ("userId", "defaultConfigurationId") REFERENCES "UserAIConfiguration"("userId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AIUsageLog" ADD CONSTRAINT "AIUsageLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIUsageLog" ADD CONSTRAINT "AIUsageLog_configurationId_fkey" FOREIGN KEY ("configurationId") REFERENCES "UserAIConfiguration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "UserAIConfiguration"
ADD CONSTRAINT "AIConfiguration_CredentialConsistency"
CHECK (
    (
        "encryptedApiKey" IS NULL
        AND "encryptionIv" IS NULL
        AND "encryptionAuthTag" IS NULL
        AND "encryptionKeyVersion" IS NULL
        AND "apiKeyLastFour" IS NULL
    )
    OR
    (
        "encryptedApiKey" IS NOT NULL
        AND "encryptionIv" IS NOT NULL
        AND "encryptionAuthTag" IS NOT NULL
        AND "encryptionKeyVersion" IS NOT NULL
        AND "encryptionKeyVersion" > 0
    )
);

ALTER TABLE "UserAIConfiguration"
ADD CONSTRAINT "AIConfiguration_ValidSettings"
CHECK (
    (
        "temperature" IS NULL
        OR "temperature" BETWEEN 0 AND 2
    )
    AND (
        "maxOutputTokens" IS NULL
        OR "maxOutputTokens" > 0
    )
    AND (
        "timeoutMs" IS NULL
        OR "timeoutMs" BETWEEN 1000 AND 300000
    )
);
ALTER TABLE "AIUsageLog"
ADD CONSTRAINT "AIUsageLog_ValidMetrics"
CHECK (
    ("inputTokens" IS NULL OR "inputTokens" >= 0)
    AND ("outputTokens" IS NULL OR "outputTokens" >= 0)
    AND ("totalTokens" IS NULL OR "totalTokens" >= 0)
    AND ("latencyMs" IS NULL OR "latencyMs" >= 0)
    AND "retryCount" >= 0
);
ALTER TABLE "UserAIPreference"
ADD CONSTRAINT "UserAIPreference_ValidDailyLimit"
CHECK (
    "dailyRequestLimit" > 0
);