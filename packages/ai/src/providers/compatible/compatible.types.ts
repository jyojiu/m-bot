import type {
  AIProvider
} from "../../types/index.js";

export interface CompatibleProviderDefinition {

  provider: AIProvider;

  name: string;

  baseUrl: string;

  supportsJsonMode: boolean;

  supportsModelDiscovery: boolean;

  tokenParameter:
    | "max_tokens"
    | "max_completion_tokens";

  additionalHeaders?: Record<string, string>;
}