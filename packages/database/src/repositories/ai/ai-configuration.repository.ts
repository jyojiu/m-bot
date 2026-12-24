import {

  AIProvider,

  AIConfigurationStatus

} from "@m-bot/ai";

import type {

  IAIConfigurationRepository,

  StoredAIConfiguration,

  StoredAIPreference

} from "@m-bot/ai";

import {
  getPrisma
} from "../../client.js";

export class PrismaAIConfigurationRepository
  implements IAIConfigurationRepository {

  async getUserPreferences(
    userId: string
  ): Promise<StoredAIPreference | null> {

    const prisma = getPrisma();

    return prisma.userAIPreference.findUnique({

      where: {
        userId
      },

      select: {

        userId: true,

        defaultConfigurationId: true,

        aiEnabled: true,

        contextSharingEnabled: true,

        contextConsentAt: true,

        dailyRequestLimit: true
      }
    });
  }

  async getConfiguration(

    userId: string,

    configurationId: string

  ): Promise<StoredAIConfiguration | null> {

    const prisma = getPrisma();

    const configuration =
      await prisma.userAIConfiguration.findUnique({

        where: {

          userId_id: {

            userId,

            id: configurationId
          }
        },

        select: {

          id: true,

          userId: true,

          name: true,

          provider: true,

          model: true,

          baseUrl: true,

          encryptedApiKey: true,

          encryptionIv: true,

          encryptionAuthTag: true,

          encryptionKeyVersion: true,

          status: true,

          temperature: true,

          maxOutputTokens: true,

          timeoutMs: true,

          lastValidatedAt: true,

          lastUsedAt: true
        }
      });

    if (!configuration) {

      return null;
    }

    return {

      ...configuration,

      provider:
        AIProvider[configuration.provider],

      status:
        AIConfigurationStatus[configuration.status]
    };
  }

  async updateLastUsedAt(

    userId: string,

    configurationId: string,

    usedAt: Date

  ): Promise<void> {

    const prisma = getPrisma();

    await prisma.userAIConfiguration.updateMany({

      where: {

        id: configurationId,

        userId,

        OR: [

          {
            lastUsedAt: null
          },

          {
            lastUsedAt: {
              lt: usedAt
            }
          }
        ]
      },

      data: {

        lastUsedAt: usedAt
      }
    });
  }
}

export const aiConfigurationRepository =
  new PrismaAIConfigurationRepository();