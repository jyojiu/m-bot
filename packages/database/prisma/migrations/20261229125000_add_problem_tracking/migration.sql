CREATE TABLE "CodingPlatformAccount" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "platform" TEXT NOT NULL,
  "handle" TEXT NOT NULL, "handleKey" TEXT NOT NULL, "syncedAt" TIMESTAMP(3),
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CodingPlatformAccount_userId_platform_key" ON "CodingPlatformAccount"("userId", "platform");
CREATE UNIQUE INDEX "CodingPlatformAccount_platform_handleKey_key" ON "CodingPlatformAccount"("platform", "handleKey");
CREATE TABLE "ProblemSolve" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "problemKey" TEXT NOT NULL, "platform" TEXT NOT NULL, "url" TEXT NOT NULL,
  "verified" BOOLEAN NOT NULL DEFAULT false, "solvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ProblemSolve_userId_problemKey_key" ON "ProblemSolve"("userId", "problemKey");
CREATE INDEX "ProblemSolve_userId_solvedAt_idx" ON "ProblemSolve"("userId", "solvedAt");
CREATE TABLE "FollowedSheet" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "catalogId" TEXT, "title" TEXT NOT NULL,
  "sourceUrl" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FollowedSheet_userId_catalogId_key" ON "FollowedSheet"("userId", "catalogId");
CREATE INDEX "FollowedSheet_userId_createdAt_idx" ON "FollowedSheet"("userId", "createdAt");
CREATE TABLE "SheetProblem" (
  "id" TEXT PRIMARY KEY, "sheetId" TEXT NOT NULL, "problemKey" TEXT NOT NULL, "url" TEXT NOT NULL,
  FOREIGN KEY ("sheetId") REFERENCES "FollowedSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SheetProblem_sheetId_problemKey_key" ON "SheetProblem"("sheetId", "problemKey");
