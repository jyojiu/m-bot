import {
  AIProvider,
  AIConfigurationStatus
} from "@m-bot/ai";

import type {
  IAIConfigurationRepository,
  StoredAIConfiguration,
  StoredAIPreference
} from "@m-bot/ai";

import type {
  CreateAIConfigurationInput,
  UpdateAIConfigurationInput,
  UpdateAIPreferenceInput
} from "./ai-configuration.types.js";

import { getPrisma } from "../../client.js";

/**
 * Safe configuration fields for user-facing operations.
 *
 * Never expose encrypted credentials, IVs or authentication tags.
 */
const configurationSummarySelect = {
  id: true,
  userId: true,
  name: true,
  provider: true,
  model: true,

  apiKeyLastFour: true,

  status: true,

  temperature: true,
  maxOutputTokens: true,
  timeoutMs: true,

  lastValidatedAt: true,
  lastUsedAt: true,

  createdAt: true,
  updatedAt: true
} as const;

/**
 * Internal configuration fields required by the AI gateway.
 */
const internalConfigurationSelect = {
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
} as const;

const preferenceSelect = {
  userId: true,
  defaultConfigurationId: true,

  aiEnabled: true,

  contextSharingEnabled: true,
  contextConsentAt: true,

  dailyRequestLimit: true
} as const;

export class PrismaAIConfigurationRepository
  implements IAIConfigurationRepository {

  /**
   * Create an AI configuration.
   *
   * New configurations must be validated before activation.
   */
  async createConfiguration(
    input: CreateAIConfigurationInput
  ) {
    const prisma = getPrisma();

    return prisma.userAIConfiguration.create({
      data: {
        id: input.id,
        userId: input.userId,

        name: input.name.trim(),
        provider: input.provider,
        model: input.model.trim(),

        baseUrl: input.baseUrl ?? null,

        encryptedApiKey:
          input.credential?.encryptedApiKey ?? null,

        encryptionIv:
          input.credential?.encryptionIv ?? null,

        encryptionAuthTag:
          input.credential?.encryptionAuthTag ?? null,

        encryptionKeyVersion:
          input.credential?.encryptionKeyVersion ?? null,

        apiKeyLastFour:
          input.credential
            ? input.apiKeyLastFour ?? null
            : null,

        status:
          AIConfigurationStatus.PENDING_VALIDATION,

        temperature:
          input.temperature ?? null,

        maxOutputTokens:
          input.maxOutputTokens ?? null,

        timeoutMs:
          input.timeoutMs ?? null
      },

      select: configurationSummarySelect
    });
  }

  /**
   * Get all configurations belonging to a user.
   */
  async getUserConfigurations(
    userId: string
  ) {
    const prisma = getPrisma();

    return prisma.userAIConfiguration.findMany({
      where: {
        userId
      },

      select: configurationSummarySelect,

      orderBy: [
        {
          createdAt: "desc"
        },
        {
          id: "asc"
        }
      ]
    });
  }

  /**
   * Get a single configuration without credential material.
   */
  async getConfigurationSummary(
    userId: string,
    configurationId: string
  ) {
    const prisma = getPrisma();

    return prisma.userAIConfiguration.findUnique({
      where: {
        userId_id: {
          userId,
          id: configurationId
        }
      },

      select: configurationSummarySelect
    });
  }

  /**
   * Get a configuration by its user-specific name.
   */
  async getConfigurationByName(
    userId: string,
    name: string
  ) {
    const prisma = getPrisma();

    return prisma.userAIConfiguration.findUnique({
      where: {
        userId_name: {
          userId,
          name: name.trim()
        }
      },

      select: configurationSummarySelect
    });
  }

  /**
   * Internal gateway operation.
   *
   * Includes encrypted credential material.
   * Never return this result directly to Discord.
   */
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

        select: internalConfigurationSelect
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

  /**
   * Count configurations belonging to a user.
   */
  async countUserConfigurations(
    userId: string
  ): Promise<number> {
    const prisma = getPrisma();

    return prisma.userAIConfiguration.count({
      where: {
        userId
      }
    });
  }

  /**
   * Update configuration settings.
   *
   * Changing credentials, model or endpoint requires
   * another connection test.
   */
  async updateConfiguration(
    userId: string,
    configurationId: string,
    input: UpdateAIConfigurationInput
  ) {
    const prisma = getPrisma();

    const requiresValidation =
      input.credential !== undefined ||
      input.model !== undefined ||
      input.baseUrl !== undefined;

    if (
      input.baseUrl !== undefined &&
      input.credential === undefined
    ) {
      throw new Error(
        "Changing the endpoint requires replacing or clearing credentials."
      );
    }

    return prisma.$transaction(async (tx) => {
      const configuration =
        await tx.userAIConfiguration.update({
          where: {
            userId_id: {
              userId,
              id: configurationId
            }
          },

          data: {
            ...(input.name !== undefined && {
              name: input.name.trim()
            }),

            ...(input.model !== undefined && {
              model: input.model.trim()
            }),

            ...(input.baseUrl !== undefined && {
              baseUrl: input.baseUrl
            }),

            ...(input.temperature !== undefined && {
              temperature: input.temperature
            }),

            ...(input.maxOutputTokens !== undefined && {
              maxOutputTokens: input.maxOutputTokens
            }),

            ...(input.timeoutMs !== undefined && {
              timeoutMs: input.timeoutMs
            }),

            ...(input.credential !== undefined && {
              encryptedApiKey:
                input.credential?.encryptedApiKey ?? null,

              encryptionIv:
                input.credential?.encryptionIv ?? null,

              encryptionAuthTag:
                input.credential?.encryptionAuthTag ?? null,

              encryptionKeyVersion:
                input.credential?.encryptionKeyVersion ?? null,

              apiKeyLastFour:
                input.credential
                  ? input.apiKeyLastFour ?? null
                  : null
            }),

            ...(requiresValidation && {
              status:
                AIConfigurationStatus.PENDING_VALIDATION,

              lastValidatedAt: null
            })
          },

          select: configurationSummarySelect
        });

      if (requiresValidation) {
        await tx.userAIPreference.updateMany({
          where: {
            userId,
            defaultConfigurationId: configurationId
          },

          data: {
            defaultConfigurationId: null,
            aiEnabled: false
          }
        });
      }

      return configuration;
    });
  }

  /**
   * Record a connection test result.
   *
   * expectedUpdatedAt prevents an old test result from
   * validating credentials that have since been changed.
   */
  async recordValidationResult(
    userId: string,
    configurationId: string,
    isValid: boolean,
    expectedUpdatedAt: Date
  ) {
    const prisma = getPrisma();

    return prisma.$transaction(async (tx) => {
      const result =
        await tx.userAIConfiguration.updateMany({
          where: {
            userId,
            id: configurationId,
            updatedAt: expectedUpdatedAt,

            status: {
              not: AIConfigurationStatus.DISABLED
            }
          },

          data: {
            status: isValid
              ? AIConfigurationStatus.ACTIVE
              : AIConfigurationStatus.INVALID,

            lastValidatedAt: new Date()
          }
        });

      if (result.count === 0) {
        throw new Error(
          "Configuration changed or is unavailable. Retry validation."
        );
      }

      if (!isValid) {
        await tx.userAIPreference.updateMany({
          where: {
            userId,
            defaultConfigurationId: configurationId
          },

          data: {
            defaultConfigurationId: null,
            aiEnabled: false
          }
        });
      }

      return tx.userAIConfiguration.findUniqueOrThrow({
        where: {
          userId_id: {
            userId,
            id: configurationId
          }
        },

        select: configurationSummarySelect
      });
    });
  }

  /**
   * Select a validated configuration as the default.
   */
  async setActiveConfiguration(
    userId: string,
    configurationId: string
  ) {
    const prisma = getPrisma();

    return prisma.$transaction(async (tx) => {
      const configuration =
        await tx.userAIConfiguration.findFirst({
          where: {
            userId,
            id: configurationId,
            status: AIConfigurationStatus.ACTIVE
          },

          select: {
            id: true
          }
        });

      if (!configuration) {
        throw new Error(
          "Configuration does not exist or is not validated."
        );
      }

      return tx.userAIPreference.upsert({
        where: {
          userId
        },

        create: {
          userId,
          defaultConfigurationId: configurationId,
          aiEnabled: true
        },

        update: {
          defaultConfigurationId: configurationId,
          aiEnabled: true
        },

        select: preferenceSelect
      });
    }, {
      isolationLevel: "Serializable"
    });
  }

  /**
   * Get the current default configuration.
   */
  async getActiveConfiguration(
    userId: string
  ) {
    const prisma = getPrisma();

    const preference =
      await prisma.userAIPreference.findUnique({
        where: {
          userId
        },

        select: {
          aiEnabled: true,

          defaultConfiguration: {
            select: configurationSummarySelect
          }
        }
      });

    if (
      !preference?.aiEnabled ||
      preference.defaultConfiguration?.status !==
        AIConfigurationStatus.ACTIVE
    ) {
      return null;
    }

    return preference.defaultConfiguration;
  }

  /**
   * Disable a configuration without deleting it.
   */
  async disableConfiguration(
    userId: string,
    configurationId: string
  ) {
    const prisma = getPrisma();

    return prisma.$transaction(async (tx) => {
      const configuration =
        await tx.userAIConfiguration.update({
          where: {
            userId_id: {
              userId,
              id: configurationId
            }
          },

          data: {
            status: AIConfigurationStatus.DISABLED
          },

          select: configurationSummarySelect
        });

      await tx.userAIPreference.updateMany({
        where: {
          userId,
          defaultConfigurationId: configurationId
        },

        data: {
          defaultConfigurationId: null,
          aiEnabled: false
        }
      });

      return configuration;
    });
  }

  /**
   * Re-enable a disabled configuration for validation.
   */
  async enableConfiguration(
    userId: string,
    configurationId: string
  ) {
    const prisma = getPrisma();

    const result =
      await prisma.userAIConfiguration.updateMany({
        where: {
          userId,
          id: configurationId,
          status: AIConfigurationStatus.DISABLED
        },

        data: {
          status:
            AIConfigurationStatus.PENDING_VALIDATION,

          lastValidatedAt: null
        }
      });

    return result.count === 1;
  }

  /**
   * Permanently delete a configuration.
   *
   * Clear the default preference before deletion.
   * Historical usage logs are retained by the schema.
   */
  async deleteConfiguration(
    userId: string,
    configurationId: string
  ): Promise<boolean> {
    const prisma = getPrisma();

    return prisma.$transaction(async (tx) => {
      await tx.userAIPreference.updateMany({
        where: {
          userId,
          defaultConfigurationId: configurationId
        },

        data: {
          defaultConfigurationId: null,
          aiEnabled: false
        }
      });

      const result =
        await tx.userAIConfiguration.deleteMany({
          where: {
            userId,
            id: configurationId
          }
        });

      return result.count === 1;
    }, {
      isolationLevel: "Serializable"
    });
  }

  /**
   * Get AI preferences.
   */
  async getUserPreferences(
    userId: string
  ): Promise<StoredAIPreference | null> {
    const prisma = getPrisma();

    return prisma.userAIPreference.findUnique({
      where: {
        userId
      },

      select: preferenceSelect
    });
  }

  /**
   * Create preferences if they do not exist.
   */
  async getOrCreateUserPreferences(
    userId: string
  ): Promise<StoredAIPreference> {
    const prisma = getPrisma();

    return prisma.userAIPreference.upsert({
      where: {
        userId
      },

      create: {
        userId
      },

      update: {},

      select: preferenceSelect
    });
  }

  /**
   * Update AI preferences and context-sharing consent.
   */
  async updateUserPreferences(
    userId: string,
    input: UpdateAIPreferenceInput
  ): Promise<StoredAIPreference> {
    const prisma = getPrisma();

    return prisma.$transaction(async (tx) => {
      if (input.aiEnabled === true) {
        const preference =
          await tx.userAIPreference.findUnique({
            where: {
              userId
            },

            select: {
              defaultConfiguration: {
                select: {
                  status: true
                }
              }
            }
          });

        if (
          preference?.defaultConfiguration?.status !==
          AIConfigurationStatus.ACTIVE
        ) {
          throw new Error(
            "Select a validated AI configuration first."
          );
        }
      }

      const data = {
        ...(input.aiEnabled !== undefined && {
          aiEnabled: input.aiEnabled
        }),

        ...(input.contextSharingEnabled !== undefined && {
          contextSharingEnabled:
            input.contextSharingEnabled,

          contextConsentAt:
            input.contextSharingEnabled
              ? new Date()
              : null
        })
      };

      return tx.userAIPreference.upsert({
        where: {
          userId
        },

        create: {
          userId,
          ...data
        },

        update: data,

        select: preferenceSelect
      });
    }, {
      isolationLevel: "Serializable"
    });
  }

  /**
   * Update the last usage timestamp.
   *
   * Prevent older requests from overwriting newer timestamps.
   */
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