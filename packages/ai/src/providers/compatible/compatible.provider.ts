import { randomUUID } from "node:crypto";

import {
  AIProvider,
  AIRole,
  AIFinishReason
} from "../../types/index.js";

import type {
  IAIProvider,
  AIProviderConfig,
  AIProviderCapabilities,
  AIRequest,
  AIResponse,
  AIConnectionResult,
  AIModel
} from "../../types/index.js";

import {
  AIError,
  AIErrorCode
} from "../../errors/index.js";

import {
  AI_DEFAULTS
} from "../../constants/index.js";

import {
  aiHttpClient
} from "../../utils/index.js";

import type {
  CompatibleProviderDefinition
} from "./compatible.types.js";

import {
  compatibleResponseSchema,
  compatibleModelsResponseSchema
} from "./compatible.schemas.js";

export class OpenAICompatibleProvider
  implements IAIProvider {

  readonly provider: AIProvider;

  constructor(
    private readonly definition:
      CompatibleProviderDefinition
  ) {

    this.provider = definition.provider;
  }

  getCapabilities(
    _model: string
  ): AIProviderCapabilities {

    return {

      textGeneration: true,

      structuredOutput: false,

      streaming: false,

      vision: false,

      toolCalling: false,

      embeddings: false,

      modelDiscovery:
        this.definition.supportsModelDiscovery
    };
  }

  private validateCredentials(
    config: AIProviderConfig
  ): void {

    if (
      config.provider !== this.provider ||
      config.baseUrl !== undefined
    ) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid AI provider configuration.",
        {
          provider: this.provider
        }
      );
    }

    if (!config.apiKey?.trim()) {

      throw new AIError(
        AIErrorCode.INVALID_API_KEY,
        "API key is required.",
        {
          provider: this.provider
        }
      );
    }
  }

  private validateConfig(
    config: AIProviderConfig
  ): void {

    this.validateCredentials(config);

    if (
      !config.model?.trim() ||
      config.model.length > 200 ||
      /\s/.test(config.model)
    ) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid model identifier.",
        {
          provider: this.provider
        }
      );
    }
  }

  private getHeaders(
    config: AIProviderConfig
  ): Record<string, string> {

    return {

      ...this.definition.additionalHeaders,

      Authorization: `Bearer ${config.apiKey}`
    };
  }

  private mapFinishReason(
    reason?: string | null
  ): AIFinishReason {

    switch (reason) {

      case "stop":
        return AIFinishReason.STOP;

      case "length":
        return AIFinishReason.LENGTH;

      case "content_filter":
        return AIFinishReason.CONTENT_FILTER;

      case "tool_calls":
      case "function_call":
        return AIFinishReason.TOOL_CALL;

      default:
        return AIFinishReason.UNKNOWN;
    }
  }

  private buildRequestBody(
    config: AIProviderConfig,
    request: AIRequest
  ): Record<string, unknown> {

    const options = request.options;

    const body: Record<string, unknown> = {

      model: config.model,

      messages: request.messages.map(message => ({

        role: message.role,

        content: message.content
      })),

      stream: false,

      [this.definition.tokenParameter]:
        options?.maxOutputTokens ??
        AI_DEFAULTS.MAX_OUTPUT_TOKENS
    };

    if (options?.temperature !== undefined) {

      body.temperature = options.temperature;
    }

    if (options?.topP !== undefined) {

      body.top_p = options.topP;
    }

    if (options?.responseFormat === "json") {

      if (!this.definition.supportsJsonMode) {

        throw new AIError(
          AIErrorCode.INVALID_CONFIGURATION,
          "Provider does not support JSON mode.",
          {
            provider: this.provider
          }
        );
      }

      body.response_format = {
        type: "json_object"
      };
    }

    return body;
  }

  async generate(
    config: AIProviderConfig,
    request: AIRequest
  ): Promise<AIResponse<string>> {

    this.validateConfig(config);

    if (
      !request.messages.some(
        message => message.role === AIRole.USER
      )
    ) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "A user message is required.",
        {
          provider: this.provider
        }
      );
    }

    const body = this.buildRequestBody(
      config,
      request
    );

    const response = await aiHttpClient.request({

      provider: this.provider,

      url:
        `${this.definition.baseUrl}/chat/completions`,

      method: "POST",

      headers: this.getHeaders(config),

      body,

      timeoutMs: request.options?.timeoutMs,

      signal: request.signal
    });

    const parsed = compatibleResponseSchema
      .safeParse(response.data);

    if (!parsed.success) {

      throw new AIError(
        AIErrorCode.INVALID_RESPONSE,
        "Invalid AI provider response.",
        {
          provider: this.provider
        }
      );
    }

    const data = parsed.data;

    const choice = data.choices[0];

    if (!choice) {

      throw new AIError(
        AIErrorCode.INVALID_RESPONSE,
        "Provider returned no choices.",
        {
          provider: this.provider
        }
      );
    }

    const finishReason = this.mapFinishReason(
      choice.finish_reason
    );

    if (
      choice.message.refusal ||
      finishReason === AIFinishReason.CONTENT_FILTER
    ) {

      throw new AIError(
        AIErrorCode.CONTENT_FILTERED,
        "Provider declined to generate content.",
        {
          provider: this.provider
        }
      );
    }

    const content = choice.message.content;

    if (!content?.trim()) {

      throw new AIError(
        AIErrorCode.INVALID_RESPONSE,
        "Provider returned no text content.",
        {
          provider: this.provider
        }
      );
    }

    return {

      requestId: randomUUID(),

      provider: this.provider,

      model: data.model ?? config.model,

      content,

      usage: {

        inputTokens:
          data.usage?.prompt_tokens ?? null,

        outputTokens:
          data.usage?.completion_tokens ?? null,

        totalTokens:
          data.usage?.total_tokens ?? null
      },

      finishReason,

      latencyMs: response.latencyMs,

      createdAt: new Date()
    };
  }

  async testConnection(
    config: AIProviderConfig
  ): Promise<AIConnectionResult> {

    const startedAt = Date.now();

    try {

      await this.generate(config, {

        messages: [
          {
            role: AIRole.USER,
            content: "Reply with OK only."
          }
        ],

        options: {

          maxOutputTokens: 512,

          timeoutMs:
            AI_DEFAULTS.CONNECTION_TEST_TIMEOUT_MS
        }
      });

      return {

        success: true,

        provider: this.provider,

        model: config.model,

        latencyMs: Date.now() - startedAt,

        message:
          `${this.definition.name} connection successful.`
      };

    } catch (error) {

      return {

        success: false,

        provider: this.provider,

        model: config.model,

        latencyMs: Date.now() - startedAt,

        message: error instanceof AIError
          ? error.message
          : "Provider connection failed."
      };
    }
  }

  async listModels(
    config: AIProviderConfig
  ): Promise<AIModel[]> {

    this.validateCredentials(config);

    if (!this.definition.supportsModelDiscovery) {

      throw new AIError(
        AIErrorCode.PROVIDER_NOT_SUPPORTED,
        "Model discovery is not supported.",
        {
          provider: this.provider
        }
      );
    }

    const response = await aiHttpClient.request({

      provider: this.provider,

      url: `${this.definition.baseUrl}/models`,

      method: "GET",

      headers: this.getHeaders(config),

      timeoutMs:
        AI_DEFAULTS.CONNECTION_TEST_TIMEOUT_MS
    });

    const parsed =
      compatibleModelsResponseSchema.safeParse(
        response.data
      );

    if (!parsed.success) {

      throw new AIError(
        AIErrorCode.INVALID_RESPONSE,
        "Invalid provider model list.",
        {
          provider: this.provider
        }
      );
    }

    const models = new Map<string, AIModel>();

    for (const model of parsed.data.data) {

      if (!this.isSupportedTextModel(model.id)) {
        continue;
      }

      models.set(model.id, {

        id: model.id,

        name: model.name ?? model.id,

        provider: this.provider,

        description:
          model.description ?? undefined,

        contextWindow:
          model.context_length ??
          model.context_window ??
          model.max_context_length ??
          undefined,

        maxOutputTokens:
          model.max_completion_tokens ??
          undefined
      });
    }

    return Array.from(models.values());
  }

  private isSupportedTextModel(
    modelId: string
  ): boolean {

    const unsupportedPatterns = [

      "embedding",
      "whisper",
      "tts",
      "transcribe",
      "moderation",
      "dall-e",
      "gpt-image",
      "realtime",
      "audio",
      "rerank",
      "text-to-speech",
      "speech-to-text"
    ];

    const normalized = modelId.toLowerCase();

    return !unsupportedPatterns.some(
      pattern => normalized.includes(pattern)
    );
  }
}