CREATE TABLE "PracticeReview" (
  "id" TEXT NOT NULL,
  "exerciseId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PracticeReview_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PracticeReview_requestId_key" ON "PracticeReview"("requestId");
CREATE INDEX "PracticeReview_exerciseId_createdAt_idx" ON "PracticeReview"("exerciseId", "createdAt");
ALTER TABLE "PracticeReview" ADD CONSTRAINT "PracticeReview_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "PracticeExercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;
