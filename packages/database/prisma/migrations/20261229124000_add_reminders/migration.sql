CREATE TABLE "ReminderPreference" (
  "userId" TEXT PRIMARY KEY, "enabled" BOOLEAN NOT NULL DEFAULT false,
  "hour" INTEGER NOT NULL DEFAULT 19 CHECK ("hour" >= 0 AND "hour" <= 23),
  "timezone" TEXT NOT NULL DEFAULT 'UTC', "learning" BOOLEAN NOT NULL DEFAULT true,
  "revision" BOOLEAN NOT NULL DEFAULT true,
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "ReminderDelivery" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "localDay" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'CLAIMED', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ReminderPreference_enabled_userId_idx" ON "ReminderPreference"("enabled", "userId");
CREATE UNIQUE INDEX "ReminderDelivery_userId_localDay_key" ON "ReminderDelivery"("userId", "localDay");
CREATE INDEX "ReminderDelivery_createdAt_idx" ON "ReminderDelivery"("createdAt");
