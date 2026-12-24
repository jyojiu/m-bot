import { z } from "zod";

const tokenCountSchema = z.number()
  .int()
  .nonnegative()
  .nullish();

export const anthropicContentBlockSchema =
  z.object({

    type: z.string(),

    text: z.string().optional()

  });

export const anthropicResponseSchema =
  z.object({

    id: z.string().optional(),

    model: z.string().optional(),

    role: z.string().optional(),

    content: z.array(
      anthropicContentBlockSchema
    ),

    stop_reason: z.string().nullish(),

    usage: z.object({

      input_tokens: tokenCountSchema,

      output_tokens: tokenCountSchema,

      cache_creation_input_tokens:
        tokenCountSchema,

      cache_read_input_tokens:
        tokenCountSchema

    }).nullish()

  });

export const anthropicModelSchema =
  z.object({

    id: z.string(),

    display_name: z.string().optional(),

    created_at: z.string().optional(),

    type: z.string().optional()

  });

export const anthropicModelsResponseSchema =
  z.object({

    data: z.array(anthropicModelSchema),

    has_more: z.boolean().optional(),

    first_id: z.string().nullish(),

    last_id: z.string().nullish()

  });

export type AnthropicResponse = z.infer<
  typeof anthropicResponseSchema
>;

export type AnthropicModel = z.infer<
  typeof anthropicModelSchema
>;