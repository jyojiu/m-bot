
import { randomUUID } from "node:crypto";

import {
  AIProvider,
  AIConfigurationResolver,
  AIUsageService,
  AIUsagePeriod,
  AIFeature,
  AIConfigurationStatus,
  AIError,
  AIErrorCode,
  AIRole,
  credentialValidator,
  getApiKeyLastFour,
  providerRegistry
} from "@m-bot/ai";

import type {
  StoredAIConfiguration,
  AIProviderConfig
} from "@m-bot/ai";

import {
  aiConfigurationRepository,
  aiUsageRepository
} from "@m-bot/database";

import {
  userRepository
} from "../repositories/index.js";

import {
  AI_CONFIGURATION_LIMITS,
  AI_PROVIDER_LABELS
} from "../constants/index.js";

import {
  getAIEncryptionService,
  getAIContainer,
  getAIGateway
} from "../infrastructure/ai/index.js";

import type {
  CreateAIConfigurationRequest,
  UpdateAIConfigurationRequest,
  AIConfigurationSummary,
  AIConfigurationListResult,
  AIConfigurationTestResult,
  AIProviderOption,
  UpdateAISettingsRequest
} from "../types/index.js";

export class AIConfigurationService {

  private readonly repository =
    aiConfigurationRepository;

  private readonly limits =
    AI_CONFIGURATION_LIMITS;

  /**
   * Get the internal user ID from a Discord ID.
   */
  private async requireUser(discordId: string) {

    const user =
      await userRepository.findByDiscordId(discordId);

    if (!user) {
      throw new AIError(
        AIErrorCode.PERMISSION_DENIED,
        "Register using /start first."
      );
    }

    if (!user.isActive) {
      throw new AIError(
        AIErrorCode.PERMISSION_DENIED,
        "Your account is inactive."
      );
    }

    if (!user.profile?.onboardingCompleted) {
      throw new AIError(
        AIErrorCode.PERMISSION_DENIED,
        "Complete your onboarding using /start first."
      );
    }

    return user;
  }

  /**
   * Validate a configuration name.
   */
  private validateName(name: string): string {

    const value = name.trim();

    if (
      value.length < this.limits.MIN_NAME_LENGTH ||
      value.length > this.limits.MAX_NAME_LENGTH
    ) {
      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        `Configuration name must be between ${
          this.limits.MIN_NAME_LENGTH
        } and ${
          this.limits.MAX_NAME_LENGTH
        } characters.`
      );
    }

    return value;
  }

  /**
   * Validate generation settings.
   */
  private validateGenerationSettings(
    input: {
      temperature?: number | null;
      maxOutputTokens?: number | null;
      timeoutMs?: number | null;
    }
  ): void {

    const {
      temperature,
      maxOutputTokens,
      timeoutMs
    } = input;

    if (
      temperature != null &&
      (
        !Number.isFinite(temperature) ||
        temperature < this.limits.MIN_TEMPERATURE ||
        temperature > this.limits.MAX_TEMPERATURE
      )
    ) {
      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Temperature must be between 0 and 2."
      );
    }

    if (
      maxOutputTokens != null &&
      (
        !Number.isInteger(maxOutputTokens) ||
        maxOutputTokens < this.limits.MIN_OUTPUT_TOKENS ||
        maxOutputTokens > this.limits.MAX_OUTPUT_TOKENS
      )
    ) {
      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid maximum output token value."
      );
    }

    if (
      timeoutMs != null &&
      (
        !Number.isInteger(timeoutMs) ||
        timeoutMs < this.limits.MIN_TIMEOUT_MS ||
        timeoutMs > this.limits.MAX_TIMEOUT_MS
      )
    ) {
      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid request timeout."
      );
    }
  }

  /**
   * Convert database enums into application enums.
   */
  private toSummary(
    configuration: Awaited<
      ReturnType<
        typeof aiConfigurationRepository.createConfiguration
      >
    >
  ): AIConfigurationSummary {

    return {
      ...configuration,

      provider:
        AIProvider[configuration.provider],

      status:
        AIConfigurationStatus[configuration.status]
    };
  }

  /**
   * Require an owned configuration.
   */
  private async requireConfiguration(
    userId: string,
    configurationId: string
  ) {

    const configuration =
      await this.repository.getConfigurationSummary(
        userId,
        configurationId
      );

    if (!configuration) {
      throw new AIError(
        AIErrorCode.CONFIGURATION_NOT_FOUND,
        "AI configuration was not found."
      );
    }

    return configuration;
  }

  /** List provider models using only an owned configuration and the normal request quota. */
  async listModels(discordId: string, name: string, requestId: string) {
    const user = await this.requireUser(discordId);
    const configuration = await this.repository.getConfigurationByName(user.id, name);
    if (!configuration) {
      throw new AIError(AIErrorCode.CONFIGURATION_NOT_FOUND, "Saved configuration not found.");
    }
    // A pending configuration can discover models before a successful connection test.
    await this.repository.getOrCreateUserPreferences(user.id);
    const resolver = new AIConfigurationResolver(this.repository, getAIEncryptionService(), providerRegistry);
    const resolved = await resolver.resolve({
      userId: user.id, configurationId: configuration.id, feature: AIFeature.CONNECTION_TEST
    });
    const adapter = providerRegistry.get(resolved.providerConfig.provider);
    if (!adapter.listModels) {
      throw new AIError(AIErrorCode.PROVIDER_NOT_SUPPORTED, "Model discovery is not supported.");
    }
    const guard = getAIContainer().requestGuard;
    await guard.reserve({
      requestId, userId: user.id, feature: AIFeature.CONNECTION_TEST,
      dailyRequestLimit: resolved.dailyRequestLimit, timeoutMs: 30000
    });
    try {
      // No API key, raw headers or configuration object is returned to Discord.
      return await adapter.listModels(resolved.providerConfig);
    } finally {
      try {
        await guard.release(user.id, requestId);
      } catch {
        console.warn("[AI Models] Reservation release failed.", { requestId });
      }
    }
  }

  /** Report recorded generation usage without contacting a provider or decrypting credentials. */
  async getUsage(discordId: string, period: AIUsagePeriod) {
    const user = await this.requireUser(discordId);
    const usage = new AIUsageService(aiUsageRepository);
    return usage.getStatistics(usage.getPeriodFilter(user.id, period));
  }

  /**
   * Return the currently available providers.
   */
  getSupportedProviders(): AIProviderOption[] {

    return providerRegistry
      .getSupportedProviders()
      .filter(provider =>
        provider !== AIProvider.CUSTOM &&
        provider !== AIProvider.OLLAMA
      )
      .map(provider => ({
        provider,

        label:
          AI_PROVIDER_LABELS[provider]
      }));
  }

  /**
   * Create a new encrypted AI configuration.
   */
  async createConfiguration(
    discordId: string,
    input: CreateAIConfigurationRequest
  ): Promise<AIConfigurationSummary> {

    const user =
      await this.requireUser(discordId);

    const name =
      this.validateName(input.name);

    this.validateGenerationSettings(input);

    const count =
      await this.repository.countUserConfigurations(
        user.id
      );

    if (
      count >=
      this.limits.MAX_CONFIGURATIONS_PER_USER
    ) {
      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Maximum number of AI configurations reached."
      );
    }

    const existing =
      await this.repository.getConfigurationByName(
        user.id,
        name
      );

    if (existing) {
      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "A configuration with this name already exists."
      );
    }

    const validated = credentialValidator.validate({
      provider: input.provider,
      model: input.model,
      apiKey: input.apiKey
    });

    providerRegistry.get(validated.provider);

    const configurationId = randomUUID();

    const encryptionService =
      getAIEncryptionService();

    const credential =
      encryptionService.encrypt(input.apiKey, {
        userId: user.id,
        configurationId
      });

    const configuration =
      await this.repository.createConfiguration({
        id: configurationId,

        userId: user.id,

        name,

        provider: validated.provider,

        model: validated.model,

        credential,

        apiKeyLastFour:
          getApiKeyLastFour(input.apiKey),

        temperature: input.temperature,

        maxOutputTokens: input.maxOutputTokens,

        timeoutMs: input.timeoutMs
      });

    return this.toSummary(configuration);
  }

  /**
   * List all configurations and the default selection.
   */
  async getConfigurations(
    discordId: string
  ): Promise<AIConfigurationListResult> {

    const user =
      await this.requireUser(discordId);

    const [configurations, preferences] =
      await Promise.all([

        this.repository.getUserConfigurations(
          user.id
        ),

        this.repository.getUserPreferences(
          user.id
        )
      ]);

    return {
      configurations:
        configurations.map(configuration =>
          this.toSummary(configuration)
        ),

      defaultConfigurationId:
        preferences?.defaultConfigurationId ?? null,

      aiEnabled:
        preferences?.aiEnabled ?? false
    };
  }

  /**
   * Get a single safe configuration summary.
   */
  async getConfiguration(
    discordId: string,
    configurationId: string
  ): Promise<AIConfigurationSummary> {

    const user =
      await this.requireUser(discordId);

    const configuration =
      await this.requireConfiguration(
        user.id,
        configurationId
      );

    return this.toSummary(configuration);
  }

  /**
   * Update a configuration.
   */
  async updateConfiguration(
    discordId: string,
    configurationId: string,
    input: UpdateAIConfigurationRequest
  ): Promise<AIConfigurationSummary> {

    const user =
      await this.requireUser(discordId);

    const existing =
      await this.requireConfiguration(
        user.id,
        configurationId
      );

    this.validateGenerationSettings(input);

    let name: string | undefined;

    if (input.name !== undefined) {

      name = this.validateName(input.name);

      const duplicate =
        await this.repository.getConfigurationByName(
          user.id,
          name
        );

      if (
        duplicate &&
        duplicate.id !== configurationId
      ) {
        throw new AIError(
          AIErrorCode.INVALID_CONFIGURATION,
          "A configuration with this name already exists."
        );
      }
    }

    const model =
      input.model !== undefined
        ? input.model.trim()
        : existing.model;

    if (
      !model ||
      model.length > this.limits.MAX_MODEL_LENGTH
    ) {
      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid model name."
      );
    }

    const provider =
      AIProvider[existing.provider];

    const credentialUpdate =
      input.apiKey !== undefined
        ? (() => {

          credentialValidator.validate({
            provider,
            model,
            apiKey: input.apiKey
          });

          const credential =
            getAIEncryptionService().encrypt(
              input.apiKey,
              {
                userId: user.id,
                configurationId
              }
            );

          return {
            credential,

            apiKeyLastFour:
              getApiKeyLastFour(input.apiKey)
          };

        })()
        : {};

    const updated =
      await this.repository.updateConfiguration(
        user.id,

        configurationId,

        {
          name,

          model:
            input.model !== undefined &&
            model !== existing.model
              ? model
              : undefined,

          temperature: input.temperature,

          maxOutputTokens: input.maxOutputTokens,

          timeoutMs: input.timeoutMs,

          ...credentialUpdate
        }
      );

    return this.toSummary(updated);
  }

  /**
   * Decrypt credentials for an internal provider request.
   */
  private buildProviderConfig(
    configuration: StoredAIConfiguration
  ): AIProviderConfig {

    if (
      !configuration.encryptedApiKey ||
      !configuration.encryptionIv ||
      !configuration.encryptionAuthTag ||
      configuration.encryptionKeyVersion === null
    ) {
      throw new AIError(
        AIErrorCode.CREDENTIAL_NOT_FOUND,
        "AI credentials are missing."
      );
    }

    const apiKey =
      getAIEncryptionService().decrypt(
        {
          encryptedApiKey:
            configuration.encryptedApiKey,

          encryptionIv:
            configuration.encryptionIv,

          encryptionAuthTag:
            configuration.encryptionAuthTag,

          encryptionKeyVersion:
            configuration.encryptionKeyVersion
        },

        {
          userId: configuration.userId,

          configurationId:
            configuration.id
        }
      );

    return credentialValidator.validate({
      provider: configuration.provider,

      model: configuration.model,

      apiKey,

      ...(configuration.baseUrl
        ? { baseUrl: configuration.baseUrl }
        : {})
    });
  }

  /**
   * Test pending or previously validated configurations.
   */

/**
 * Test an AI configuration through the protected AI gateway.
 */
async testConfiguration(
  discordId: string,
  configurationId: string,
  requestId?: string
): Promise<AIConfigurationTestResult> {

  // 1. Verify user and configuration ownership.

  const user =
    await this.requireUser(discordId);

  const configuration =
    await this.requireConfiguration(
      user.id,
      configurationId
    );

  // 2. Reject disabled configurations.

  if (
    configuration.status ===
    AIConfigurationStatus.DISABLED
  ) {

    throw new AIError(
      AIErrorCode.CONFIGURATION_INACTIVE,
      "Enable this configuration before testing it."
    );
  }

  // 3. Ensure user AI preferences exist.

  await this.repository
    .getOrCreateUserPreferences(user.id);

  const startedAt = Date.now();

  const provider =
    AIProvider[configuration.provider];

  // 4. Execute protected connection test.

  let latencyMs: number;

  try {

    const response =
      await getAIGateway().generate({

        requestId,

        userId: user.id,

        configurationId,

        feature: AIFeature.CONNECTION_TEST,

        messages: [
          {
            role: AIRole.USER,

            content: "Reply with OK only."
          }
        ],

        options: {

          maxOutputTokens:
            this.limits.CONNECTION_TEST_MAX_TOKENS,

          timeoutMs:
            this.limits.CONNECTION_TEST_TIMEOUT_MS,

          responseFormat: "text"
        }
      });

    latencyMs = response.latencyMs;

  } catch (error) {

    const errorCode =
      error instanceof AIError
        ? error.code
        : AIErrorCode.UNKNOWN_ERROR;

    const invalidConfiguration =
      errorCode === AIErrorCode.INVALID_API_KEY ||
      errorCode === AIErrorCode.MODEL_NOT_FOUND ||
      errorCode === AIErrorCode.PERMISSION_DENIED;

    // Only invalidate confirmed configuration failures.

    if (invalidConfiguration) {

      await this.repository.recordValidationResult(

        user.id,

        configurationId,

        false,

        configuration.updatedAt
      );
    }

    return {

      success: false,

      configurationId,

      provider,

      model: configuration.model,

      latencyMs: Date.now() - startedAt,

      errorCode,

      message:
        this.getConnectionErrorMessage(errorCode)
    };
  }

  // 5. Record successful validation.
  //
  // Keep this outside the provider try/catch.
  // A database failure is different from a provider failure.

  await this.repository.recordValidationResult(

    user.id,

    configurationId,

    true,

    configuration.updatedAt
  );

  // 6. Return safe connection metadata.

  return {

    success: true,

    configurationId,

    provider,

    model: configuration.model,

    latencyMs,

    message:
      "AI connection verified successfully."
  };
}


  /**
   * Select a validated configuration as the default.
   */
  async selectConfiguration(
    discordId: string,
    configurationId: string
  ) {

    const user =
      await this.requireUser(discordId);

    const configuration =
      await this.requireConfiguration(
        user.id,
        configurationId
      );

    if (
      configuration.status !==
      AIConfigurationStatus.ACTIVE
    ) {
      throw new AIError(
        AIErrorCode.CONFIGURATION_INACTIVE,
        "Test this configuration successfully before selecting it."
      );
    }

    return this.repository.setActiveConfiguration(
      user.id,
      configurationId
    );
  }

  /**
   * Get the user's active default configuration.
   */
  async getActiveConfiguration(
    discordId: string
  ): Promise<AIConfigurationSummary | null> {

    const user =
      await this.requireUser(discordId);

    const configuration =
      await this.repository.getActiveConfiguration(
        user.id
      );

    return configuration
      ? this.toSummary(configuration)
      : null;
  }

  /**
   * Disable a configuration.
   */
  async disableConfiguration(
    discordId: string,
    configurationId: string
  ): Promise<AIConfigurationSummary> {

    const user =
      await this.requireUser(discordId);

    await this.requireConfiguration(
      user.id,
      configurationId
    );

    const configuration =
      await this.repository.disableConfiguration(
        user.id,
        configurationId
      );

    return this.toSummary(configuration);
  }

  /**
   * Return a disabled configuration to pending validation.
   */
  async enableConfiguration(
    discordId: string,
    configurationId: string
  ): Promise<boolean> {

    const user =
      await this.requireUser(discordId);

    await this.requireConfiguration(
      user.id,
      configurationId
    );

    return this.repository.enableConfiguration(
      user.id,
      configurationId
    );
  }

  /**
   * Remove a configuration.
   */
  async removeConfiguration(
    discordId: string,
    configurationId: string
  ): Promise<boolean> {

    const user =
      await this.requireUser(discordId);

    await this.requireConfiguration(
      user.id,
      configurationId
    );

    return this.repository.deleteConfiguration(
      user.id,
      configurationId
    );
  }

  /**
   * Get AI preferences.
   */
  async getPreferences(discordId: string) {

    const user =
      await this.requireUser(discordId);

    return this.repository.getOrCreateUserPreferences(
      user.id
    );
  }

  /**
   * Update AI preferences.
   */
  async updatePreferences(
    discordId: string,
    input: UpdateAISettingsRequest
  ) {

    const user =
      await this.requireUser(discordId);

    return this.repository.updateUserPreferences(
      user.id,
      input
    );
  }

  /**
   * Convert provider errors into safe user-facing messages.
   */
private getConnectionErrorMessage(
  code: AIErrorCode
): string {

  switch (code) {

    case AIErrorCode.INVALID_API_KEY:
      return "The API key was rejected by the provider.";

    case AIErrorCode.MODEL_NOT_FOUND:
      return "The selected model could not be found.";

    case AIErrorCode.PERMISSION_DENIED:
      return "The API key does not have the required permissions.";

    case AIErrorCode.INSUFFICIENT_QUOTA:
      return "Your provider account has insufficient quota.";

    case AIErrorCode.RATE_LIMIT_EXCEEDED:
      return "Provider rate limit reached. Try again later.";

    case AIErrorCode.REQUEST_TIMEOUT:
      return "The connection test timed out.";

    case AIErrorCode.PROVIDER_UNAVAILABLE:
      return "The AI provider is temporarily unavailable.";

    case AIErrorCode.INVALID_CONFIGURATION:
      return "The provider configuration is invalid.";

    case AIErrorCode.DAILY_LIMIT_EXCEEDED:
      return "Your daily AI request limit has been reached.";

    case AIErrorCode.CONCURRENT_LIMIT_EXCEEDED:
      return "You have too many active AI requests.";

    case AIErrorCode.DUPLICATE_REQUEST:
      return "This connection test has already been submitted.";

    case AIErrorCode.CREDENTIAL_NOT_FOUND:
      return "API credentials are missing. Update your configuration.";

    case AIErrorCode.DECRYPTION_FAILED:
      return "Unable to access stored credentials.";

    case AIErrorCode.CONFIGURATION_INACTIVE:
      return "Enable this configuration before testing it.";

    default:
      return "Unable to verify the AI connection.";
  }
}
}

export const aiConfigurationService =
  new AIConfigurationService();
