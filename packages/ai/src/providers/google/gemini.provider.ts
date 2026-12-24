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
  geminiResponseSchema,
  geminiModelsResponseSchema
} from "./gemini.schemas.js";

export class GeminiProvider implements IAIProvider {

  readonly provider = AIProvider.GOOGLE;

  private readonly baseUrl =
    "https://generativelanguage.googleapis.com/v1beta";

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

  private validateConfig(
    config: AIProviderConfig
  ): void {

    if (
      config.provider !== this.provider ||
      config.baseUrl !== undefined
    ) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid Gemini configuration."
      );
    }

    if (!config.apiKey?.trim()) {

      throw new AIError(
        AIErrorCode.INVALID_API_KEY,
        "Gemini API key is required."
      );
    }

    this.normalizeModel(config.model);
  }

  private normalizeModel(
    model: string
  ): string {

    const normalized = model
      .trim()
      .replace(/^models\//, "");

    if (
      !/^[a-zA-Z0-9._-]{1,200}$/
        .test(normalized)
    ) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid Gemini model identifier."
      );
    }

    return normalized;
  }

  private getHeaders(
    config: AIProviderConfig
  ): Record<string, string> {

    return {
      "x-goog-api-key": config.apiKey!
    };
  }

  private mapFinishReason(
    reason?: string
  ): AIFinishReason {

    switch (reason) {

      case "STOP":
        return AIFinishReason.STOP;

      case "MAX_TOKENS":
        return AIFinishReason.LENGTH;

      case "SAFETY":
      case "RECITATION":
      case "BLOCKLIST":
      case "PROHIBITED_CONTENT":
      case "SPII":
        return AIFinishReason.CONTENT_FILTER;

      default:
        return AIFinishReason.UNKNOWN;
    }
  }

  async generate(
    config: AIProviderConfig,
    request: AIRequest
  ): Promise<AIResponse<string>> {

    this.validateConfig(config);

    const model = this.normalizeModel(
      config.model
    );

    const systemInstructions = request.messages
      .filter(message =>
        message.role === AIRole.SYSTEM
      )
      .map(message => message.content)
      .join("\n\n");

    const contents = request.messages
      .filter(message =>
        message.role !== AIRole.SYSTEM
      )
      .map(message => ({

        role:
          message.role === AIRole.ASSISTANT
            ? "model"
            : "user",

        parts: [
          {
            text: message.content
          }
        ]
      }));

    if (
      contents.length === 0 ||
      contents[0]?.role !== "user"
    ) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "A user message is required."
      );
    }

    const generationConfig = {

      temperature:
        request.options?.temperature,

      maxOutputTokens:
        request.options?.maxOutputTokens ??
        AI_DEFAULTS.MAX_OUTPUT_TOKENS,

      topP:
        request.options?.topP,

      responseMimeType:
        request.options?.responseFormat === "json"
          ? "application/json"
          : undefined
    };

    const body = {

      contents,

      systemInstruction: systemInstructions
        ? {
            parts: [
              {
                text: systemInstructions
              }
            ]
          }
        : undefined,

      generationConfig
    };

    const response = await aiHttpClient.request({

      provider: this.provider,

      url:
        `${this.baseUrl}/models/${model}:generateContent`,

      method: "POST",

      headers: this.getHeaders(config),

      body,

      timeoutMs: request.options?.timeoutMs,

      signal: request.signal
    });

    const parsed = geminiResponseSchema.safeParse(
      response.data
    );

    if (!parsed.success) {

      throw new AIError(
        AIErrorCode.INVALID_RESPONSE,
        "Invalid Gemini response structure."
      );
    }

    const data = parsed.data;

    const candidate = data.candidates?.[0];

    const finishReason = this.mapFinishReason(
      candidate?.finishReason
    );

    if (
      (
        data.promptFeedback?.blockReason &&
        data.promptFeedback.blockReason !==
          "BLOCK_REASON_UNSPECIFIED"
      ) ||
      finishReason === AIFinishReason.CONTENT_FILTER
    ) {

      throw new AIError(
        AIErrorCode.CONTENT_FILTERED,
        "Gemini blocked the generated content."
      );
    }

    const content = candidate?.content?.parts
      ?.filter(part => !part.thought)
      .map(part => part.text ?? "")
      .join("") ?? "";

    if (!content.trim()) {

      throw new AIError(
        AIErrorCode.INVALID_RESPONSE,
        "Gemini returned no text content."
      );
    }

    const usage = data.usageMetadata;

    const outputTokens =
      usage?.candidatesTokenCount === undefined
        ? null
        : usage.candidatesTokenCount +
          (usage.thoughtsTokenCount ?? 0);

    return {

      requestId: randomUUID(),

      provider: this.provider,

      model: data.modelVersion ?? model,

      content,

      usage: {

        inputTokens:
          usage?.promptTokenCount ?? null,

        outputTokens,

        totalTokens:
          usage?.totalTokenCount ?? null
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

        message: "Gemini connection successful."
      };

    } catch (error) {

      return {

        success: false,

        provider: this.provider,

        model: config.model,

        latencyMs: Date.now() - startedAt,

        message: error instanceof AIError
          ? error.message
          : "Gemini connection failed."
      };
    }
  }

  async listModels(
    config: AIProviderConfig
  ): Promise<AIModel[]> {

    if (
      config.provider !== this.provider ||
      !config.apiKey?.trim() ||
      config.baseUrl !== undefined
    ) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid Gemini credentials."
      );
    }

    const models = new Map<string, AIModel>();

    let nextPageToken: string | undefined;

    let pageCount = 0;

    do {

      const url = new URL(
        `${this.baseUrl}/models`
      );

      url.searchParams.set(
        "pageSize",
        "100"
      );

      if (nextPageToken) {

        url.searchParams.set(
          "pageToken",
          nextPageToken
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
        geminiModelsResponseSchema.safeParse(
          response.data
        );

      if (!parsed.success) {

        throw new AIError(
          AIErrorCode.INVALID_RESPONSE,
          "Invalid Gemini model list."
        );
      }

      for (const model of parsed.data.models ?? []) {

        if (
          !model.supportedGenerationMethods
            ?.includes("generateContent")
        ) {
          continue;
        }

        const id = model.name.replace(
          /^models\//,
          ""
        );

        models.set(id, {

          id,

          name: model.displayName ?? id,

          provider: this.provider,

          description: model.description,

          contextWindow: model.inputTokenLimit,

          maxOutputTokens: model.outputTokenLimit
        });
      }

      nextPageToken = parsed.data.nextPageToken;

      pageCount++;

      if (nextPageToken && pageCount >= 20) {

        throw new AIError(
          AIErrorCode.INVALID_RESPONSE,
          "Gemini model discovery pagination limit exceeded."
        );
      }

    } while (nextPageToken);

    return Array.from(models.values());
  }
}