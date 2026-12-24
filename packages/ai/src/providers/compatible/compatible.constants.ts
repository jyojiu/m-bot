import {
  AIProvider
} from "../../types/index.js";

import type {
  CompatibleProviderDefinition
} from "./compatible.types.js";

export const COMPATIBLE_PROVIDERS:
  readonly CompatibleProviderDefinition[] = [

  {
    provider: AIProvider.OPENAI,
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    supportsJsonMode: true,
    supportsModelDiscovery: true,
    tokenParameter: "max_completion_tokens"
  },

  {
    provider: AIProvider.GROQ,
    name: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    supportsJsonMode: true,
    supportsModelDiscovery: true,
    tokenParameter: "max_completion_tokens"
  },

  {
    provider: AIProvider.DEEPSEEK,
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    supportsJsonMode: true,
    supportsModelDiscovery: true,
    tokenParameter: "max_tokens"
  },

  {
    provider: AIProvider.OPENROUTER,
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    supportsJsonMode: true,
    supportsModelDiscovery: true,
    tokenParameter: "max_tokens",

    additionalHeaders: {
      "X-Title": "TARS"
    }
  },

  {
    provider: AIProvider.MISTRAL,
    name: "Mistral",
    baseUrl: "https://api.mistral.ai/v1",
    supportsJsonMode: true,
    supportsModelDiscovery: true,
    tokenParameter: "max_tokens"
  }

];