import type {
  ExperienceLevel,
  OnboardingStep
} from "@m-bot/database";

export interface OnboardingData {
  experienceLevel: ExperienceLevel;
  preferredLanguages: string[];
  interests: string[];
  learningGoals: string[];
  dailyLearningMinutes: number;
}

export type OnboardingUpdate =
  | {
      step: "EXPERIENCE_LEVEL";
      value: ExperienceLevel;
    }
  | {
      step: "PROGRAMMING_LANGUAGES";
      value: string[];
    }
  | {
      step: "TECHNICAL_INTERESTS";
      value: string[];
    }
  | {
      step: "LEARNING_GOALS";
      value: string[];
    }
  | {
      step: "DAILY_COMMITMENT";
      value: number;
    };

export interface OnboardingProgress {
  currentStep: OnboardingStep;
  completed: boolean;
}