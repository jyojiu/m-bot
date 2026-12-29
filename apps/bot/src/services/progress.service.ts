import { AssessmentStatus, getPrisma } from "@m-bot/database";
import { userRepository } from "../repositories/index.js";
import { MentorRequestError } from "./mentor.service.js";
import { ACTIVITY_LOOKBACK_DAYS, calculateStreak, calculateXP } from "../utils/progress.utils.js";

export const progressService = {
  async get(discordId: string) {
    const user = await userRepository.findByDiscordId(discordId);
    if (!user?.profile?.onboardingCompleted || !user.isActive) throw new MentorRequestError("Complete onboarding with `/start`.");
    const now = new Date();
    const from = new Date(now.getTime() - (ACTIVITY_LOOKBACK_DAYS + 1) * 86400000);
    const prisma = getPrisma();
    const userId = user.id;
    const [assessments, milestones, exercises, recentAssessments, recentMilestones, recentReviews, legacyReviews] =
      await prisma.$transaction([
        prisma.assessmentSession.count({ where: { userId, status: AssessmentStatus.COMPLETED } }),
        prisma.learningRoadmapTask.count({ where: { roadmap: { userId }, completedAt: { not: null } } }),
        prisma.practiceExercise.count({ where: { userId, reviewCount: { gt: 0 } } }),
        prisma.assessmentSession.findMany({ where: { userId, status: AssessmentStatus.COMPLETED, finishedAt: { gte: from } }, select: { finishedAt: true } }),
        prisma.learningRoadmapTask.findMany({ where: { roadmap: { userId }, completedAt: { gte: from } }, select: { completedAt: true } }),
        prisma.practiceReview.findMany({ where: { exercise: { userId }, createdAt: { gte: from } }, select: { createdAt: true } }),
        // Include the latest review from exercises created before the event migration.
        prisma.practiceExercise.findMany({ where: { userId, lastReviewedAt: { gte: from } }, select: { lastReviewedAt: true } })
      ], { isolationLevel: "RepeatableRead" });
    const dates = [
      ...recentAssessments.map(row => row.finishedAt),
      ...recentMilestones.map(row => row.completedAt),
      ...recentReviews.map(row => row.createdAt),
      ...legacyReviews.map(row => row.lastReviewedAt)
    ].filter((date): date is Date => date !== null);
    return {
      assessments, milestones, exercises,
      ...calculateXP(assessments, milestones, exercises),
      ...calculateStreak(dates, user.profile.timezone, now)
    };
  }
};
