import { getPrisma } from "@m-bot/database";
import { userRepository } from "../repositories/index.js";
import { MentorRequestError } from "./mentor.service.js";
import { nextRevision, type RevisionGrade } from "../utils/revision-schedule.utils.js";

async function owner(discordId: string) {
  const user = await userRepository.findByDiscordId(discordId);
  if (!user?.isActive || !user.profile?.onboardingCompleted) throw new MentorRequestError("Complete onboarding using `/start` first.");
  return user.id;
}

function text(value: string, max: number) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) throw new MentorRequestError("Enter valid, non-empty text.");
  return trimmed;
}

export const studyService = {
  async addNote(discordId: string, topic: string, content: string) {
    const userId = await owner(discordId);
    return getPrisma().studyNote.create({ data: { userId, topic: text(topic, 100), content: text(content, 3000) } });
  },
  async notes(discordId: string) {
    const userId = await owner(discordId);
    return getPrisma().studyNote.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, topic: true } });
  },
  async note(discordId: string, id: string) {
    const userId = await owner(discordId);
    return getPrisma().studyNote.findFirst({ where: { userId, id } });
  },
  async deleteNote(discordId: string, id: string) {
    const userId = await owner(discordId);
    return (await getPrisma().studyNote.deleteMany({ where: { userId, id } })).count === 1;
  },
  async addCard(discordId: string, topic: string, question: string, answer: string) {
    const userId = await owner(discordId);
    return getPrisma().revisionCard.create({ data: { userId, topic: text(topic, 100), question: text(question, 500), answer: text(answer, 1500) } });
  },
  async cards(discordId: string, dueOnly: boolean) {
    const userId = await owner(discordId);
    // The answer must not be included in a due-card listing.
    return getPrisma().revisionCard.findMany({
      where: { userId, ...(dueOnly ? { dueAt: { lte: new Date() } } : {}) },
      orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: 5,
      select: { id: true, topic: true, question: true, dueAt: true }
    });
  },
  async reveal(discordId: string, id: string) {
    const userId = await owner(discordId);
    return getPrisma().revisionCard.findFirst({ where: { userId, id }, select: { question: true, answer: true } });
  },
  async grade(discordId: string, id: string, grade: RevisionGrade) {
    const userId = await owner(discordId);
    const prisma = getPrisma();
    const now = new Date();
    const card = await prisma.revisionCard.findFirst({ where: { userId, id, dueAt: { lte: now } } });
    if (!card) return null;
    const next = nextRevision(card.stage, grade, now);
    // Match the old due date; simultaneous submissions cannot advance a card twice.
    const result = await prisma.revisionCard.updateMany({
      where: { userId, id, dueAt: card.dueAt, stage: card.stage }, data: next
    });
    return result.count === 1 ? next : null;
  },
  async deleteCard(discordId: string, id: string) {
    const userId = await owner(discordId);
    return (await getPrisma().revisionCard.deleteMany({ where: { userId, id } })).count === 1;
  }
};
