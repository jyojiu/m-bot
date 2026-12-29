import { z } from "zod";

import {
  AIRole,
  AIFeature
} from "../../types/index.js";

import {
  AI_VALIDATION_LIMITS as LIMITS
} from "./validation.constants.js";

export const identifierSchema = z.string()
  .min(1)
  .max(LIMITS.MAX_ID_LENGTH)
  .regex(/^[a-zA-Z0-9_-]+$/);

export const aiMessageSchema = z.object({

  role: z.nativeEnum(AIRole),

  content: z.string()

    .min(1)

    .max(LIMITS.MAX_MESSAGE_CHARACTERS)

    .refine(
      value => value.trim().length > 0,
      "Message content cannot be empty."
    )

}).strict();

export const generationOptionsSchema = z.object({

  temperature: z.number()

    .finite()

    .min(LIMITS.MIN_TEMPERATURE)

    .max(LIMITS.MAX_TEMPERATURE)

    .optional(),

  maxOutputTokens: z.number()

    .int()

    .min(LIMITS.MIN_OUTPUT_TOKENS)

    .max(LIMITS.MAX_OUTPUT_TOKENS)

    .optional(),

  topP: z.number()

    .finite()

    .min(LIMITS.MIN_TOP_P)

    .max(LIMITS.MAX_TOP_P)

    .optional(),

  timeoutMs: z.number()

    .int()

    .min(LIMITS.MIN_TIMEOUT_MS)

    .max(LIMITS.MAX_TIMEOUT_MS)

    .optional(),

  responseFormat: z.enum([
    "text",
    "json"
  ]).optional()

}).strict();

export const gatewayRequestSchema = z.object({

  userId: identifierSchema,

  feature: z.nativeEnum(AIFeature),

  configurationId:
    identifierSchema.optional(),

  requestId:
    identifierSchema.optional(),

  messages: z.array(aiMessageSchema)

    .min(1)

    .max(LIMITS.MAX_MESSAGES),

  options:
    generationOptionsSchema.optional(),

  developerContext: z.string()

    .trim()

    .min(1)

    .max(4000)

    .optional(),

  signal:
    z.instanceof(AbortSignal).optional()

}).strict();