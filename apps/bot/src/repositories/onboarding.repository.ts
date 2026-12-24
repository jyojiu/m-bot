import { getPrisma } from "@m-bot/database";

import type {
  Prisma,
  OnboardingStep
} from "@m-bot/database";

export class OnboardingRepository {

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
    expectedStep: OnboardingStep,
    data: Prisma.DeveloperProfileUpdateManyMutationInput
  ) {
    return getPrisma().developerProfile.updateMany({
      where: {
        id: profileId,
        onboardingStep: expectedStep,
        onboardingCompleted: false
      },
      data
    });
  }
}

export const onboardingRepository =
  new OnboardingRepository();