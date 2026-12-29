-- CreateEnum
CREATE TYPE "AssessmentMode" AS ENUM ('MCQ', 'DESCRIPTIVE');

-- AlterTable
ALTER TABLE "AssessmentQuestion" ADD COLUMN     "evaluationFeedback" TEXT,
ADD COLUMN     "misconceptions" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "rubric" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "rubricScores" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "score" INTEGER,
ADD COLUMN     "writtenAnswer" TEXT,
ALTER COLUMN "correctIndex" DROP NOT NULL;

-- AlterTable
ALTER TABLE "AssessmentSession" ADD COLUMN     "mode" "AssessmentMode" NOT NULL DEFAULT 'MCQ',
ADD COLUMN     "pointsEarned" INTEGER NOT NULL DEFAULT 0;

UPDATE "AssessmentQuestion"
SET "score" =
    CASE
        WHEN "isCorrect" = TRUE THEN 10
        ELSE 0
    END
WHERE "answeredAt" IS NOT NULL
  AND "score" IS NULL;

UPDATE "AssessmentSession"
SET "pointsEarned" = "correctCount" * 10;