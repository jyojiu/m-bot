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

import {
  ANTHROPIC_CONSTANTS
} from "./anthropic.constants.js";

import {
  anthropicResponseSchema,
  anthropicModelsResponseSchema
} from "./anthropic.schemas.js";

export class AnthropicProvider implements IAIProvider {

  readonly provider = AIProvider.ANTHROPIC;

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

      modelDiscovery: true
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
        "Invalid Anthropic configuration.",
        {
          provider: this.provider
        }
      );
    }

    if (!config.apiKey?.trim()) {

      throw new AIError(
        AIErrorCode.INVALID_API_KEY,
        "Anthropic API key is required.",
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
        "Invalid Anthropic model identifier.",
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

      "x-api-key": config.apiKey!,

      "anthropic-version":
        ANTHROPIC_CONSTANTS.API_VERSION
    };
  }

  private mapFinishReason(
    reason?: string | null
  ): AIFinishReason {

    switch (reason) {

      case "end_turn":
      case "stop_sequence":

        return AIFinishReason.STOP;

      case "max_tokens":
      case "model_context_window_exceeded":

        return AIFinishReason.LENGTH;

      case "tool_use":

        return AIFinishReason.TOOL_CALL;

      case "refusal":

        return AIFinishReason.CONTENT_FILTER;

      default:

        return AIFinishReason.UNKNOWN;
    }
  }

  private buildRequestBody(
    config: AIProviderConfig,
    request: AIRequest
  ): Record<string, unknown> {

    const systemInstructions =
      request.messages
        .filter(
          message =>
            message.role === AIRole.SYSTEM
        )
        .map(message => message.content)
        .join("\n\n");

    const messages = request.messages

      .filter(
        message =>
          message.role !== AIRole.SYSTEM
      )

      .map(message => ({

        role:
          message.role === AIRole.ASSISTANT
            ? "assistant"
            : "user",

        content: message.content

      }));

    if (
      messages.length === 0 ||
      messages[0]?.role !== "user"
    ) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "A user message is required.",
        {
          provider: this.provider
        }
      );
    }

    const options = request.options;

    if (options?.responseFormat === "json") {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "JSON mode is not implemented for Anthropic yet.",
        {
          provider: this.provider
        }
      );
    }

    const body: Record<string, unknown> = {

      model: config.model,

      messages,

      max_tokens:
        options?.maxOutputTokens ??
        AI_DEFAULTS.MAX_OUTPUT_TOKENS,

      stream: false
    };

    if (systemInstructions) {

      body.system = systemInstructions;
    }

    if (
      options?.temperature !== undefined &&
      (
        !Number.isFinite(options.temperature) ||
        options.temperature < 0 ||
        options.temperature > 1
      )
    ) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Anthropic temperature must be between 0 and 1.",
        {
          provider: this.provider
        }
      );
    }

    if (options?.temperature !== undefined) {

      body.temperature = options.temperature;
    }

    if (options?.topP !== undefined) {

      body.top_p = options.topP;
    }

    return body;
  }

  async generate(
    config: AIProviderConfig,
    request: AIRequest
  ): Promise<AIResponse<string>> {

    this.validateConfig(config);

    const body = this.buildRequestBody(
      config,
      request
    );

    const response = await aiHttpClient.request({

      provider: this.provider,

      url:
        `${ANTHROPIC_CONSTANTS.BASE_URL}/messages`,

      method: "POST",

      headers: this.getHeaders(config),

      body,

      timeoutMs: request.options?.timeoutMs,

      signal: request.signal
    });

    const parsed = anthropicResponseSchema
      .safeParse(response.data);

    if (!parsed.success) {

      throw new AIError(
        AIErrorCode.INVALID_RESPONSE,
        "Invalid Anthropic response structure.",
        {
          provider: this.provider
        }
      );
    }

    const data = parsed.data;

    const finishReason = this.mapFinishReason(
      data.stop_reason
    );

    if (
      finishReason ===
      AIFinishReason.CONTENT_FILTER
    ) {

      throw new AIError(
        AIErrorCode.CONTENT_FILTERED,
        "Anthropic declined to generate content.",
        {
          provider: this.provider
        }
      );
    }

    const content = data.content

      .filter(block => block.type === "text")

      .map(block => block.text ?? "")

      .join("\n");

    if (!content.trim()) {

      throw new AIError(
        AIErrorCode.INVALID_RESPONSE,
        "Anthropic returned no text content.",
        {
          provider: this.provider
        }
      );
    }

    const usage = data.usage;

    const inputTokens =
      usage?.input_tokens == null

        ? null

        : usage.input_tokens +
          (usage.cache_creation_input_tokens ?? 0) +
          (usage.cache_read_input_tokens ?? 0);

    const outputTokens =
      usage?.output_tokens ?? null;

    const totalTokens =

      inputTokens !== null &&
      outputTokens !== null

        ? inputTokens + outputTokens

        : null;

    return {

      requestId: randomUUID(),

      provider: this.provider,

      model: data.model ?? config.model,

      content,

      usage: {

        inputTokens,

        outputTokens,

        totalTokens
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

          maxOutputTokens:
            ANTHROPIC_CONSTANTS
              .CONNECTION_TEST_MAX_TOKENS,

          timeoutMs:
            AI_DEFAULTS
              .CONNECTION_TEST_TIMEOUT_MS
        }
      });

      return {

        success: true,

        provider: this.provider,

        model: config.model,

        latencyMs: Date.now() - startedAt,

        message: "Anthropic connection successful."
      };

    } catch (error) {

      return {

        success: false,

        provider: this.provider,

        model: config.model,

        latencyMs: Date.now() - startedAt,

        message: error instanceof AIError
          ? error.message
          : "Anthropic connection failed."
      };
    }
  }

  async listModels(
    config: AIProviderConfig
  ): Promise<AIModel[]> {

    this.validateCredentials(config);

    const models = new Map<string, AIModel>();

    const visitedCursors = new Set<string>();

    let afterId: string | undefined;

    for (
      let page = 0;
      page < ANTHROPIC_CONSTANTS
        .MAX_MODEL_DISCOVERY_PAGES;
      page++
    ) {

      const url = new URL(
        `${ANTHROPIC_CONSTANTS.BASE_URL}/models`
      );

      url.searchParams.set(

        "limit",

        String(
          ANTHROPIC_CONSTANTS.MODEL_PAGE_SIZE
        )
      );

      if (afterId) {

        url.searchParams.set(
          "after_id",
          afterId
        );
      }

      const response = await aiHttpClient.request({

        provider: this.provider,

        url: url.toString(),

        method: "GET",

        headers: this.getHeaders(config),

        timeoutMs:
          AI_DEFAULTS.CONNECTION_TEST_TIMEOUT_MS
      });

      const parsed =
        anthropicModelsResponseSchema.safeParse(
          response.data
        );

      if (!parsed.success) {

        throw new AIError(
          AIErrorCode.INVALID_RESPONSE,
          "Invalid Anthropic model list.",
          {
            provider: this.provider
          }
        );
      }

      const data = parsed.data;

      for (const model of data.data) {

        models.set(model.id, {

          id: model.id,

          name: model.display_name ?? model.id,

          provider: this.provider
        });
      }

      if (!data.has_more) {

        return Array.from(models.values());
      }

      if (
        !data.last_id ||
        visitedCursors.has(data.last_id)
      ) {

        throw new AIError(
          AIErrorCode.INVALID_RESPONSE,
          "Invalid Anthropic pagination cursor.",
          {
            provider: this.provider
          }
        );
      }

      afterId = data.last_id;

      visitedCursors.add(afterId);
    }

    throw new AIError(
      AIErrorCode.INVALID_RESPONSE,
      "Anthropic model discovery page limit exceeded.",
      {
        provider: this.provider
      }
    );
  }
}