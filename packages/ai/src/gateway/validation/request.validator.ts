import { randomUUID } from "node:crypto";

import {

  AIRole,

  AIFeature

} from "../../types/index.js";

import type {

  AIGatewayRequest,

  AIMessage,

  AIGenerationOptions

} from "../../types/index.js";

import {

  AIError,

  AIErrorCode

} from "../../errors/index.js";

import {

  AI_VALIDATION_LIMITS as LIMITS

} from "./validation.constants.js";

import {

  gatewayRequestSchema,

  generationOptionsSchema

} from "./request.schemas.js";

import {

  AI_FEATURE_POLICIES

} from "./feature-policies.js";

import type {

  AIFeaturePolicy

} from "./feature-policies.js";

export interface ValidatedAIGatewayRequest
  extends AIGatewayRequest {

  requestId: string;
}

export class AIRequestValidator {

  validate(
    input: unknown
  ): ValidatedAIGatewayRequest {

    const parsed =
      gatewayRequestSchema.safeParse(input);

    if (!parsed.success) {

      const field =
        parsed.error.issues[0]?.path.join(".");

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        field
          ? `Invalid AI request field: ${field}.`
          : "Invalid AI request."
      );
    }

    const request = parsed.data;

    if (

      request.developerContext !== undefined &&

      request.feature !== AIFeature.GENERAL_CHAT

    ) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        "Developer context is not supported for this feature."
      );
    }

    this.validateCancellation(
      request.signal
    );

    const policy = this.getFeaturePolicy(
      request.feature
    );

    this.validateMessages(

      request.messages,

      policy
    );

    this.validateOptions(

      request.feature,

      request.options ?? {}
    );

    return {

      ...request,

      requestId:
        request.requestId ?? randomUUID()
    };
  }

  getFeaturePolicy(
    feature: AIFeature
  ): AIFeaturePolicy {

    const policy = AI_FEATURE_POLICIES[feature];

    if (!policy) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        "Unsupported AI feature."
      );
    }

    return policy;
  }

  validateCancellation(
    signal?: AbortSignal
  ): void {

    if (signal?.aborted) {

      throw new AIError(

        AIErrorCode.REQUEST_CANCELLED,

        "AI request was cancelled."
      );
    }
  }

  private validateMessages(

    messages: AIMessage[],

    policy: AIFeaturePolicy

  ): void {

    if (
      messages.length > policy.maxMessages
    ) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        `This feature supports a maximum of ${policy.maxMessages} messages.`
      );
    }

    let totalCharacters = 0;

    let totalBytes = 0;

    let systemCharacters = 0;

    let conversationStarted = false;

    let hasUserMessage = false;

    for (const message of messages) {

      totalCharacters +=
        message.content.length;

      totalBytes += Buffer.byteLength(
        message.content,
        "utf8"
      );

      if (message.role === AIRole.SYSTEM) {

        if (conversationStarted) {

          throw new AIError(

            AIErrorCode.INVALID_REQUEST,

            "System messages must appear before conversation messages."
          );
        }

        systemCharacters +=
          message.content.length;

        continue;
      }

      if (!conversationStarted) {

        if (message.role !== AIRole.USER) {

          throw new AIError(

            AIErrorCode.INVALID_REQUEST,

            "Conversation must start with a user message."
          );
        }

        conversationStarted = true;
      }

      if (message.role === AIRole.USER) {

        hasUserMessage = true;
      }
    }

    if (!hasUserMessage) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        "At least one user message is required."
      );
    }

    const lastMessage =
      messages[messages.length - 1];

    if (lastMessage?.role !== AIRole.USER) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        "Conversation must end with a user message."
      );
    }

    if (
      systemCharacters >
      LIMITS.MAX_SYSTEM_CHARACTERS
    ) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        "System instructions exceed the allowed size."
      );
    }

    if (
      totalCharacters >
      LIMITS.MAX_TOTAL_CHARACTERS ||

      totalCharacters >
      policy.maxInputCharacters ||

      totalBytes >
      LIMITS.MAX_TOTAL_INPUT_BYTES
    ) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        "AI request exceeds the allowed input size."
      );
    }
  }

  validateOptions(

    feature: AIFeature,

    options: AIGenerationOptions

  ): AIGenerationOptions {

    const parsed =
      generationOptionsSchema.safeParse(
        options
      );

    if (!parsed.success) {

      const field =
        parsed.error.issues[0]?.path.join(".");

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        field
          ? `Invalid generation option: ${field}.`
          : "Invalid generation options."
      );
    }

    const validated = parsed.data;

    const policy = this.getFeaturePolicy(
      feature
    );

    if (

      validated.maxOutputTokens !== undefined &&

      validated.maxOutputTokens >
      policy.maxOutputTokens

    ) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        `This feature allows a maximum of ${policy.maxOutputTokens} output tokens.`
      );
    }

    if (

      validated.timeoutMs !== undefined &&

      validated.timeoutMs >
      policy.maxTimeoutMs

    ) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        `This feature allows a maximum timeout of ${policy.maxTimeoutMs}ms.`
      );
    }

    if (

      validated.responseFormat === "json" &&

      !policy.allowJsonResponse

    ) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        "JSON responses are not enabled for this feature."
      );
    }

    return validated;
  }
}

export const aiRequestValidator =
  new AIRequestValidator();