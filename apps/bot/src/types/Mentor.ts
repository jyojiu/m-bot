import type {
  AIResponse
} from "@m-bot/ai";

export interface MentorQuestionRequest {

  discordId: string;

  question: string;

  requestId?: string;
}

export interface MentorSkillContext {

  name: string;

  level: string;
}

export interface MentorDeveloperContext {

  experienceLevel: string;

  yearsOfExperience: number;

  preferredLanguages: string[];

  interests: string[];

  learningGoals: string[];

  dailyLearningMinutes: number;

  skills: MentorSkillContext[];
}

export type MentorMemoryResult =

  | "DISABLED"

  | "SAVED"

  | "NOT_SAVED";

export type MentorAnswer =
  AIResponse<string> & {

    memoryStatus: MentorMemoryResult;
  };