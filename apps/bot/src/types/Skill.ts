import type {
  ExperienceLevel,
  SkillCategory
} from "@m-bot/database";

export interface SkillFilter {
  category?: SkillCategory;
  level?: ExperienceLevel;
  page?: number;
  pageSize?: number;
}

export interface SkillAssignmentInput {
  userId: string;
  preferredLanguages: string[];
  interests: string[];
}

export interface SkillStatistics {
  totalSkills: number;
  beginnerSkills: number;
  intermediateSkills: number;
  advancedSkills: number;
  expertSkills: number;
  totalExperiencePoints: number;
  averageProficiency: number;
}