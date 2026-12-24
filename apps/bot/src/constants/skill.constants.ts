import { SkillCategory } from "@m-bot/database";

export const INTEREST_SKILL_MAPPING: Record<
  string,
  readonly SkillCategory[]
> = {
  DSA: [
    SkillCategory.DATA_STRUCTURES,
    SkillCategory.ALGORITHMS
  ],

  Frontend: [
    SkillCategory.FRONTEND
  ],

  Backend: [
    SkillCategory.BACKEND
  ],

  "Full Stack": [
    SkillCategory.FRONTEND,
    SkillCategory.BACKEND,
    SkillCategory.DATABASE
  ],

  "System Design": [
    SkillCategory.SYSTEM_DESIGN
  ],

  DevOps: [
    SkillCategory.DEVOPS
  ],

  "Cloud Computing": [
    SkillCategory.CLOUD
  ],

  Databases: [
    SkillCategory.DATABASE
  ],

  Cybersecurity: [
    SkillCategory.SECURITY
  ],

  "Software Testing": [
    SkillCategory.TESTING
  ],

  "Software Architecture": [
    SkillCategory.SYSTEM_DESIGN,
    SkillCategory.SOFTWARE_ENGINEERING
  ]
};

export const INTEREST_SKILL_NAMES: Record<
  string,
  readonly string[]
> = {
  "AI / ML": [
    "Artificial Intelligence",
    "Machine Learning",
    "Large Language Models",
    "Prompt Engineering"
  ],

  "Mobile Development": [
    "Kotlin",
    "Swift"
  ]
};

export const PROFICIENCY_THRESHOLDS = {
  INTERMEDIATE: 40,
  ADVANCED: 75,
  EXPERT: 90
} as const;

export const SKILLS_PER_PAGE = 8;