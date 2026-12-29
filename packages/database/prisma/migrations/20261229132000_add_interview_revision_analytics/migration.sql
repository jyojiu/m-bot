CREATE TABLE "RevisionReview" (
 "id" TEXT PRIMARY KEY, "cardId" TEXT NOT NULL, "grade" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("cardId") REFERENCES "RevisionCard"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "RevisionReview_cardId_createdAt_idx" ON "RevisionReview"("cardId","createdAt");
CREATE TABLE "InterviewSession" (
 "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "activeUserId" TEXT, "topic" TEXT NOT NULL,
 "difficulty" "AssessmentDifficulty" NOT NULL, "roundCount" INTEGER NOT NULL CHECK ("roundCount" BETWEEN 1 AND 5),
 "answeredCount" INTEGER NOT NULL DEFAULT 0, "scoreTotal" INTEGER NOT NULL DEFAULT 0,
 "currentQuestion" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'ACTIVE',
 "pendingRequestId" TEXT, "pendingUntil" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "finishedAt" TIMESTAMP(3),
 FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "InterviewSession_activeUserId_key" ON "InterviewSession"("activeUserId");
CREATE INDEX "InterviewSession_userId_createdAt_idx" ON "InterviewSession"("userId","createdAt");
CREATE TABLE "InterviewTurn" (
 "id" TEXT PRIMARY KEY, "sessionId" TEXT NOT NULL, "position" INTEGER NOT NULL,
 "question" TEXT NOT NULL, "answer" TEXT NOT NULL, "feedback" TEXT NOT NULL, "score" INTEGER NOT NULL CHECK ("score" BETWEEN 0 AND 10),
 FOREIGN KEY ("sessionId") REFERENCES "InterviewSession"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "InterviewTurn_sessionId_position_key" ON "InterviewTurn"("sessionId","position");
