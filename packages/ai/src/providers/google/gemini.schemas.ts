import { z } from "zod";

const tokenCountSchema = z.number()
  .int()
  .nonnegative()
  .optional();

export const geminiPartSchema = z.object({

  text: z.string().optional(),

  thought: z.boolean().optional()

});

export const geminiCandidateSchema = z.object({

  content: z.object({

    role: z.string().optional(),

    parts: z.array(
      geminiPartSchema
    ).optional()

  }).optional(),

  finishReason: z.string().optional()

});

export const geminiResponseSchema = z.object({

  candidates: z.array(
    geminiCandidateSchema
  ).optional(),

  usageMetadata: z.object({

    promptTokenCount: tokenCountSchema,

    candidatesTokenCount: tokenCountSchema,

    thoughtsTokenCount: tokenCountSchema,

    totalTokenCount: tokenCountSchema

  }).optional(),

  promptFeedback: z.object({

    blockReason: z.string().optional()

  }).optional(),

  modelVersion: z.string().optional()

});

export const geminiModelSchema = z.object({

  name: z.string(),

  displayName: z.string().optional(),

  description: z.string().optional(),

  inputTokenLimit: z.number().optional(),

  outputTokenLimit: z.number().optional(),

  supportedGenerationMethods:
    z.array(z.string()).optional()

});

export const geminiModelsResponseSchema = z.object({

  models: z.array(
    geminiModelSchema
  ).optional(),

  nextPageToken: z.string().optional()

});

export type GeminiResponse = z.infer<
  typeof geminiResponseSchema
>;

export type GeminiModel = z.infer<
  typeof geminiModelSchema
>;