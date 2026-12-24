import { getPrisma } from "@m-bot/database";
import type { Prisma } from "@m-bot/database";

export class SettingsRepository {

  async getProfile(discordId: string) {
    return getPrisma().developerProfile.findFirst({
      where: {
        user: {
          discordId
        }
      }
    });
  }

  async updateProfile(
    profileId: string,
    data: Prisma.DeveloperProfileUpdateInput
  ) {
    return getPrisma().developerProfile.update({
      where: {
        id: profileId
      },
      data
    });
  }
}

export const settingsRepository =
  new SettingsRepository();