import { AssessmentStatus, getPrisma } from "@m-bot/database";
import { userRepository } from "../repositories/index.js";
import { MentorRequestError } from "./mentor.service.js";
import { buildAssessmentInsights } from "../utils/assessment-insights.utils.js";

async function requireUser(discordId: string) {
  const user = await userRepository.findByDiscordId(discordId);
  if (!user) throw new MentorRequestError("Register using `/start` first.");
  return user;
}

export const assessmentInsightsService = {
  async history(discordId: string, page: number) {
    const { id: userId } = await requireUser(discordId);
    const pageSize = 8;
    const prisma = getPrisma();
    // Every query is scoped to the caller; no answers or answer keys leave the database.
    const [total, sessions] = await prisma.$transaction([
      prisma.assessmentSession.count({ where: { userId } }),
      prisma.assessmentSession.findMany({
        where: { userId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          topic: true, mode: true, status: true, questionCount: true,
          answeredCount: true, pointsEarned: true, createdAt: true
        }
      })
    ]);
    return { total, sessions, pages: Math.ceil(total / pageSize) };
  },

  async insights(discordId: string) {
    const { id: userId } = await requireUser(discordId);
    // Use a bounded history of completed assessments only. Cancelled sessions cannot bias the result.
    const evidence = await getPrisma().assessmentQuestion.findMany({
      where: { answeredAt: { not: null }, session: { userId, status: AssessmentStatus.COMPLETED } },
      orderBy: [{ answeredAt: "desc" }, { id: "desc" }],
      take: 500,
      select: { concept: true, score: true, isCorrect: true, session: { select: { topic: true } } }
    });
    return {
      sampleSize: evidence.length,
      ...buildAssessmentInsights(evidence.map(row => ({
        topic: row.session.topic, concept: row.concept, score: row.score, isCorrect: row.isCorrect
      })))
    };
  }
};
