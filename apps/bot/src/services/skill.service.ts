import { ExperienceLevel } from "@m-bot/database";

import type { SkillCategory } from "@m-bot/database";

import { skillRepository } from "../repositories/index.js";

import type {
  SkillAssignmentInput,
  SkillFilter,
  SkillStatistics
} from "../types/index.js";

import {
  INTEREST_SKILL_MAPPING,
  INTEREST_SKILL_NAMES,
  PROFICIENCY_THRESHOLDS,
  SKILLS_PER_PAGE
} from "../constants/index.js";

export class SkillService {

  calculateLevel(proficiency: number): ExperienceLevel {

    if (
      !Number.isFinite(proficiency) ||
      proficiency < 0 ||
      proficiency > 100
    ) {
      throw new Error(
        "Proficiency must be between 0 and 100."
      );
    }

    if (proficiency >= PROFICIENCY_THRESHOLDS.EXPERT) {
      return ExperienceLevel.EXPERT;
    }

    if (proficiency >= PROFICIENCY_THRESHOLDS.ADVANCED) {
      return ExperienceLevel.ADVANCED;
    }

    if (proficiency >= PROFICIENCY_THRESHOLDS.INTERMEDIATE) {
      return ExperienceLevel.INTERMEDIATE;
    }

    return ExperienceLevel.BEGINNER;
  }

  async initializeUserSkills(
    input: SkillAssignmentInput
  ) {

    const names = new Set<string>(
      input.preferredLanguages
    );

    const categories = new Set<SkillCategory>();

    for (const interest of input.interests) {

      const mappedCategories =
        INTEREST_SKILL_MAPPING[interest] ?? [];

      for (const category of mappedCategories) {
        categories.add(category);
      }

      const mappedNames =
        INTEREST_SKILL_NAMES[interest] ?? [];

      for (const name of mappedNames) {
        names.add(name);
      }
    }

    const skills =
      await skillRepository.findByNamesOrCategories(
        [...names],
        [...categories]
      );

    if (skills.length === 0) {
      return {
        assignedSkills: 0
      };
    }

    const result = await skillRepository.assignSkills(
      input.userId,
      skills.map(skill => skill.id)
    );

    return {
      assignedSkills: result.count
    };
  }

  async getUserSkills(
    userId: string,
    filter: SkillFilter = {}
  ) {

    const page = filter.page ?? 1;
    const pageSize = filter.pageSize ?? SKILLS_PER_PAGE;

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 20
    ) {
      throw new Error("Invalid pagination parameters.");
    }

    return skillRepository.getUserSkills(userId, {
      ...filter,
      page,
      pageSize
    });
  }

  async getStatistics(
    userId: string
  ): Promise<SkillStatistics> {

    const { summary, levels } =
      await skillRepository.getUserSkillStatistics(userId);

    const getLevelCount = (
        level: ExperienceLevel
        ): number => {
        const count = levels.find(
            item => item.level === level
        )?._count;

        if (typeof count === "object" && count !== null) {
            return count._all ?? 0;
        }

        return 0;
    };

    return {
      totalSkills: summary._count._all,

      beginnerSkills:
        getLevelCount(ExperienceLevel.BEGINNER),

      intermediateSkills:
        getLevelCount(ExperienceLevel.INTERMEDIATE),

      advancedSkills:
        getLevelCount(ExperienceLevel.ADVANCED),

      expertSkills:
        getLevelCount(ExperienceLevel.EXPERT),

      totalExperiencePoints:
        summary._sum.experiencePoints ?? 0,

      averageProficiency:
        summary._avg.proficiency ?? 0
    };
  }
}

export const skillService = new SkillService();