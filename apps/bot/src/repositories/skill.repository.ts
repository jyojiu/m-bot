import { getPrisma } from "@m-bot/database";

import type {
  Prisma,
  SkillCategory
} from "@m-bot/database";

import type { SkillFilter } from "../types/index.js";

export class SkillRepository {

  async findByNamesOrCategories(
    names: string[],
    categories: SkillCategory[]
  ) {
    return getPrisma().skill.findMany({
      where: {
        OR: [
          {
            name: {
              in: names
            }
          },
          {
            category: {
              in: categories
            }
          }
        ]
      }
    });
  }

  async assignSkills(
    userId: string,
    skillIds: string[]
  ) {
    return getPrisma().userSkill.createMany({
      data: skillIds.map(skillId => ({
        userId,
        skillId
      })),
      skipDuplicates: true
    });
  }

  async getUserSkills(
    userId: string,
    filter: SkillFilter = {}
  ) {
    const page = filter.page ?? 1;
    const pageSize = filter.pageSize ?? 8;

    const where: Prisma.UserSkillWhereInput = {
      userId
    };

    if (filter.category) {
      where.skill = {
        category: filter.category
      };
    }

    if (filter.level) {
      where.level = filter.level;
    }

    const prisma = getPrisma();

    const [skills, total] = await prisma.$transaction([
      prisma.userSkill.findMany({
        where,
        include: {
          skill: true
        },
        orderBy: [
          {
            proficiency: "desc"
          },
          {
            skill: {
              name: "asc"
            }
          },
          {
            id: "asc"
          }
        ],
        skip: (page - 1) * pageSize,
        take: pageSize
      }),

      prisma.userSkill.count({
        where
      })
    ]);

    return {
      skills,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize)
    };
  }

  async getUserSkillStatistics(userId: string) {

    const prisma = getPrisma();

    const [summary, levels] = await prisma.$transaction([
      prisma.userSkill.aggregate({
        where: {
          userId
        },
        _count: {
          _all: true
        },
        _avg: {
          proficiency: true
        },
        _sum: {
          experiencePoints: true
        }
      }),

      prisma.userSkill.groupBy({
        by: ["level"],
        where: {
          userId
        },
        orderBy: {
            level: "asc"
        },
        _count: {
          _all: true
        }
      })
    ]);

    return {
      summary,
      levels
    };
  }
}

export const skillRepository = new SkillRepository();