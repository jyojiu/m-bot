import type {
  AIProvider,
  AIProviderConfig,
  AIProviderCapabilities,
  AIModel,
  AIConnectionResult
} from "./provider.types.js";

import type {
  AIRequest
} from "./request.types.js";

import type {
  AIResponse
} from "./response.types.js";

export interface IAIProvider {

  readonly provider: AIProvider;

  getCapabilities(
    model: string
  ): AIProviderCapabilities;

  generate(
    config: AIProviderConfig,
    request: AIRequest
  ): Promise<AIResponse<string>>;

  testConnection(
    config: AIProviderConfig
  ): Promise<AIConnectionResult>;

  listModels?(
    config: AIProviderConfig
  ): Promise<AIModel[]>;
}