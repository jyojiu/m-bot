import type { ExperienceLevel } from "@m-bot/database";

export type SettingsUpdate =
  | {
      field: "experienceLevel";
      value: ExperienceLevel;
    }
  | {
      field: "preferredLanguages";
      value: string[];
    }
  | {
      field: "interests";
      value: string[];
    }
  | {
      field: "learningGoals";
      value: string[];
    }
  | {
      field: "dailyLearningMinutes";
      value: number;
    }
  | {
      field: "timezone";
      value: string;
    };

export type SettingsField = SettingsUpdate["field"];