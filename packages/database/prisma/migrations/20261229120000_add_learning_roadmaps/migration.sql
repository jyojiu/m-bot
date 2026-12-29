CREATE TABLE "LearningRoadmap" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "goal" TEXT NOT NULL,
    "weeks" INTEGER NOT NULL CHECK ("weeks" BETWEEN 1 AND 8),
    "dailyMinutes" INTEGER NOT NULL CHECK ("dailyMinutes" BETWEEN 10 AND 240),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LearningRoadmap_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LearningRoadmapTask" (
    "id" TEXT NOT NULL,
    "roadmapId" TEXT NOT NULL,
    "position" INTEGER NOT NULL CHECK ("position" BETWEEN 1 AND 8),
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "LearningRoadmapTask_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LearningRoadmap_requestId_key" ON "LearningRoadmap"("requestId");
CREATE INDEX "LearningRoadmap_userId_createdAt_idx" ON "LearningRoadmap"("userId", "createdAt");
CREATE UNIQUE INDEX "LearningRoadmapTask_roadmapId_position_key" ON "LearningRoadmapTask"("roadmapId", "position");

ALTER TABLE "LearningRoadmap" ADD CONSTRAINT "LearningRoadmap_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LearningRoadmapTask" ADD CONSTRAINT "LearningRoadmapTask_roadmapId_fkey" FOREIGN KEY ("roadmapId") REFERENCES "LearningRoadmap"("id") ON DELETE CASCADE ON UPDATE CASCADE;
