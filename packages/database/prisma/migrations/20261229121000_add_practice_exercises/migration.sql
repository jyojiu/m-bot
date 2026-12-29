CREATE TABLE "PracticeExercise" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "topic" TEXT NOT NULL,
  "difficulty" "AssessmentDifficulty" NOT NULL,
  "title" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "examples" TEXT NOT NULL,
  "hints" TEXT[] NOT NULL,
  "reviewCount" INTEGER NOT NULL DEFAULT 0,
  "lastReviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PracticeExercise_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PracticeExercise_requestId_key" ON "PracticeExercise"("requestId");
CREATE INDEX "PracticeExercise_userId_createdAt_idx" ON "PracticeExercise"("userId", "createdAt");
ALTER TABLE "PracticeExercise" ADD CONSTRAINT "PracticeExercise_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
