import { z } from "zod";

const tokenCountSchema = z.number()
  .int()
  .nonnegative()
  .nullish();

export const compatibleMessageSchema = z.object({

  role: z.string().optional(),

  content: z.string().nullish(),

  refusal: z.string().nullish()

});

export const compatibleChoiceSchema = z.object({

  index: z.number().optional(),

  message: compatibleMessageSchema,

  finish_reason: z.string().nullish()

});

export const compatibleResponseSchema = z.object({

  id: z.string().optional(),

  model: z.string().optional(),

  choices: z.array(
    compatibleChoiceSchema
  ),

  usage: z.object({

    prompt_tokens: tokenCountSchema,

    completion_tokens: tokenCountSchema,

    total_tokens: tokenCountSchema

  }).nullish()

});

export const compatibleModelSchema = z.object({

  id: z.string(),

  name: z.string().optional(),

  description: z.string().nullish(),

  owned_by: z.string().optional(),

  context_length: z.number().nullish(),

  context_window: z.number().nullish(),

  max_context_length: z.number().nullish(),

  max_completion_tokens: z.number().nullish()

});

export const compatibleModelsResponseSchema =
  z.object({

    data: z.array(
      compatibleModelSchema
    )

  });

export type CompatibleResponse = z.infer<
  typeof compatibleResponseSchema
>;

export type CompatibleModel = z.infer<
  typeof compatibleModelSchema
>;