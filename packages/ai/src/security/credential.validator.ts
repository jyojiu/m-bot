import { z } from "zod";

import {
  AIProvider
} from "../types/index.js";

import {
  AIError,
  AIErrorCode
} from "../errors/index.js";

const credentialSchema = z.object({

  provider: z.nativeEnum(AIProvider),

  model: z.string()
    .trim()
    .min(1)
    .max(200),

  apiKey: z.string()
    .min(1)
    .max(2048)
    .refine(
      value => !/\s/.test(value),
      "API key must not contain whitespace."
    )
    .optional(),

  baseUrl: z.string()
    .url()
    .max(2048)
    .optional()

}).strict();

export type CredentialInput = z.infer<
  typeof credentialSchema
>;

export class CredentialValidator {

  validate(input: unknown): CredentialInput {

    const result =
      credentialSchema.safeParse(input);

    if (!result.success) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Invalid AI provider configuration."
      );
    }

    const config = result.data;

    if (
      config.provider === AIProvider.CUSTOM ||
      config.provider === AIProvider.OLLAMA
    ) {

      throw new AIError(
        AIErrorCode.PROVIDER_NOT_SUPPORTED,
        "Custom and local providers are not enabled yet."
      );
    }

    if (config.baseUrl !== undefined) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "Custom endpoints are not currently allowed."
      );
    }

    if (!config.apiKey) {

      throw new AIError(
        AIErrorCode.INVALID_API_KEY,
        "An API key is required."
      );
    }

    return config;
  }
}

export const credentialValidator =
  new CredentialValidator();