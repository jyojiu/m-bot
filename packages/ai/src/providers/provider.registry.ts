import {
  AIProvider
} from "../types/index.js";

import type {
  IAIProvider
} from "../types/index.js";

import {
  AIError,
  AIErrorCode
} from "../errors/index.js";

import {
  GeminiProvider
} from "./google/gemini.provider.js";

import {
  OpenAICompatibleProvider
} from "./compatible/compatible.provider.js";

import {
  COMPATIBLE_PROVIDERS
} from "./compatible/compatible.constants.js";

import {
  AnthropicProvider
} from "./anthropic/anthropic.provider.js";

export class AIProviderRegistry {

  private readonly providers =
    new Map<AIProvider, IAIProvider>();

  register(provider: IAIProvider): void {

    if (this.providers.has(provider.provider)) {

      throw new AIError(
        AIErrorCode.INVALID_CONFIGURATION,
        "AI provider is already registered."
      );
    }

    this.providers.set(
      provider.provider,
      provider
    );
  }

  get(provider: AIProvider): IAIProvider {

    const adapter = this.providers.get(provider);

    if (!adapter) {

      throw new AIError(
        AIErrorCode.PROVIDER_NOT_SUPPORTED,
        `Provider ${provider} is not supported yet.`
      );
    }

    return adapter;
  }

  has(provider: AIProvider): boolean {

    return this.providers.has(provider);
  }

  getSupportedProviders(): AIProvider[] {

    return Array.from(
      this.providers.keys()
    );
  }

  getAll(): IAIProvider[] {

    return Array.from(
      this.providers.values()
    );
  }
}

export const providerRegistry =
  new AIProviderRegistry();

providerRegistry.register(
  new GeminiProvider()
);

for (const definition of COMPATIBLE_PROVIDERS) {

  providerRegistry.register(
    new OpenAICompatibleProvider(definition)
  );
};

providerRegistry.register(
  new AnthropicProvider()
);