import type {
  AIProvider,
  AIProviderConfig,
  AIGenerationOptions,
  AIFeature
} from "../../types/index.js";

export enum AIConfigurationStatus {
  PENDING_VALIDATION = "PENDING_VALIDATION",
  ACTIVE = "ACTIVE",
  INVALID = "INVALID",
  DISABLED = "DISABLED"
}

export interface StoredAIConfiguration {

  id: string;

  userId: string;

  name: string;

  provider: AIProvider;

  model: string;

  baseUrl: string | null;

  encryptedApiKey: string | null;

  encryptionIv: string | null;

  encryptionAuthTag: string | null;

  encryptionKeyVersion: number | null;

  status: AIConfigurationStatus;

  temperature: number | null;

  maxOutputTokens: number | null;

  timeoutMs: number | null;

  lastValidatedAt: Date | null;

  lastUsedAt: Date | null;
}

export interface StoredAIPreference {

  userId: string;

  defaultConfigurationId: string | null;

  aiEnabled: boolean;

  contextSharingEnabled: boolean;

  contextConsentAt: Date | null;

  dailyRequestLimit: number;
}

export interface ResolveConfigurationInput {

  userId: string;

  feature: AIFeature;

  configurationId?: string;

  options?: AIGenerationOptions;
}

export interface ResolvedAIConfiguration {

  configurationId: string;

  userId: string;

  configurationName: string;

  providerConfig: AIProviderConfig;

  options: AIGenerationOptions;

  dailyRequestLimit: number;

  contextSharingEnabled: boolean;
}