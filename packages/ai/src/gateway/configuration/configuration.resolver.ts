import {
  AIError,
  AIErrorCode
} from "../../errors/index.js";

import {
  AI_DEFAULTS
} from "../../constants/index.js";

import {
  EncryptionService,
  credentialValidator
} from "../../security/index.js";

import {
  AIProviderRegistry
} from "../../providers/index.js";

import type {
  AIGenerationOptions,
  AIProviderConfig
} from "../../types/index.js";

import {
  AIConfigurationStatus
} from "./configuration.types.js";

import type {
  StoredAIConfiguration,
  ResolveConfigurationInput,
  ResolvedAIConfiguration
} from "./configuration.types.js";

import type {
  IAIConfigurationRepository
} from "./configuration.repository.js";

import {

  AI_FEATURE_POLICIES

} from "../validation/feature-policies.js";

import{

  AIFeature

} from "../../types/index.js";

export class AIConfigurationResolver {

  constructor(

    private readonly repository:
      IAIConfigurationRepository,

    private readonly encryptionService:
      EncryptionService,

    private readonly providerRegistry:
      AIProviderRegistry

  ) {}


async resolve(
  input: ResolveConfigurationInput
): Promise<ResolvedAIConfiguration> {

  if (!input.userId?.trim()) {

    throw new AIError(
      AIErrorCode.INVALID_REQUEST,
      "User ID is required."
    );
  }

  const isConnectionTest =
    input.feature === AIFeature.CONNECTION_TEST;

  // 1. Retrieve user AI preferences.

  const preferences =
    await this.repository.getUserPreferences(
      input.userId
    );

  if (
    !preferences ||
    (!isConnectionTest && !preferences.aiEnabled)
  ) {

    throw new AIError(
      AIErrorCode.AI_DISABLED,
      "AI features are not enabled for this user."
    );
  }

  // 2. Connection tests require an explicit configuration.

  if (
    isConnectionTest &&
    !input.configurationId
  ) {

    throw new AIError(
      AIErrorCode.INVALID_REQUEST,
      "A configuration ID is required for connection testing."
    );
  }

  const configurationId =
    input.configurationId ??
    preferences.defaultConfigurationId;

  if (!configurationId) {

    throw new AIError(
      AIErrorCode.DEFAULT_CONFIGURATION_NOT_SET,
      "No AI configuration has been selected."
    );
  }

  // 3. Retrieve owned configuration.

  const configuration =
    await this.repository.getConfiguration(
      input.userId,
      configurationId
    );

  if (
    !configuration ||
    configuration.userId !== input.userId ||
    configuration.id !== configurationId
  ) {

    throw new AIError(
      AIErrorCode.CONFIGURATION_NOT_FOUND,
      "AI configuration was not found."
    );
  }

  // 4. Validate configuration status.

  if (isConnectionTest) {

    if (
      configuration.status ===
      AIConfigurationStatus.DISABLED
    ) {

      throw new AIError(
        AIErrorCode.CONFIGURATION_INACTIVE,
        "Enable this configuration before testing it."
      );
    }

  } else {

    if (
      configuration.status !==
      AIConfigurationStatus.ACTIVE
    ) {

      throw new AIError(
        AIErrorCode.CONFIGURATION_INACTIVE,
        "The selected AI configuration is not active.",
        {
          provider: configuration.provider
        }
      );
    }
  }

  // 5. Verify provider registration.

  this.providerRegistry.get(
    configuration.provider
  );

  // 6. Resolve generation options.

  const options: AIGenerationOptions =
    isConnectionTest
      ? {
          maxOutputTokens: 512,

          timeoutMs:
            AI_DEFAULTS.CONNECTION_TEST_TIMEOUT_MS,

          responseFormat: "text"
        }
      : this.resolveOptions(
          configuration,
          input.feature,
          input.options
        );

  // 7. Decrypt credentials.

  const apiKey =
    this.decryptCredential(configuration);

  // 8. Validate provider configuration.

  const providerConfig: AIProviderConfig = {

    provider: configuration.provider,

    model: configuration.model,

    apiKey,

    baseUrl:
      configuration.baseUrl ?? undefined
  };

  credentialValidator.validate(
    providerConfig
  );

  // 9. Return internal configuration.

  return {

    configurationId: configuration.id,

    userId: configuration.userId,

    configurationName: configuration.name,

    providerConfig,

    options,

    dailyRequestLimit:
      preferences.dailyRequestLimit,

    contextSharingEnabled:
      !isConnectionTest &&
      preferences.contextSharingEnabled &&
      preferences.contextConsentAt !== null
  };
}


  private decryptCredential(
    configuration: StoredAIConfiguration
  ): string {

    const {

      encryptedApiKey,

      encryptionIv,

      encryptionAuthTag,

      encryptionKeyVersion

    } = configuration;

    if (
      !encryptedApiKey ||
      !encryptionIv ||
      !encryptionAuthTag ||
      encryptionKeyVersion === null
    ) {

      throw new AIError(
        AIErrorCode.CREDENTIAL_NOT_FOUND,
        "AI provider credentials are missing.",
        {
          provider: configuration.provider
        }
      );
    }

    return this.encryptionService.decrypt(

      {

        encryptedApiKey,

        encryptionIv,

        encryptionAuthTag,

        encryptionKeyVersion

      },

      {

        userId: configuration.userId,

        configurationId: configuration.id

      }
    );
  }

private resolveOptions(

  configuration: StoredAIConfiguration,

  feature: AIFeature,

  requestOptions?: AIGenerationOptions

): AIGenerationOptions {

  const policy = AI_FEATURE_POLICIES[feature];

  if (!policy) {

    throw new AIError(

      AIErrorCode.INVALID_REQUEST,

      "Unsupported AI feature."
    );
  }

  return {

    temperature:

      requestOptions?.temperature ??

      configuration.temperature ??

      undefined,

    maxOutputTokens:

      requestOptions?.maxOutputTokens ??

      Math.min(

        configuration.maxOutputTokens ??
          AI_DEFAULTS.MAX_OUTPUT_TOKENS,

        policy.maxOutputTokens
      ),

    timeoutMs:

      requestOptions?.timeoutMs ??

      Math.min(

        configuration.timeoutMs ??
          AI_DEFAULTS.REQUEST_TIMEOUT_MS,

        policy.maxTimeoutMs
      ),

    topP:

      requestOptions?.topP,

    responseFormat:

      requestOptions?.responseFormat ??
      "text"
  };
}
}