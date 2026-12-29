import type {
  AIProvider,
  AIConfigurationStatus,
  AIErrorCode
} from "@m-bot/ai";

export interface CreateAIConfigurationRequest {
  name: string;

  provider: AIProvider;

  model: string;

  apiKey: string;

  temperature?: number | null;

  maxOutputTokens?: number | null;

  timeoutMs?: number | null;
}

export interface UpdateAIConfigurationRequest {
  name?: string;

  model?: string;

  apiKey?: string;

  temperature?: number | null;

  maxOutputTokens?: number | null;

  timeoutMs?: number | null;
}

export interface AIConfigurationSummary {
  id: string;

  userId: string;

  name: string;

  provider: AIProvider;

  model: string;

  apiKeyLastFour: string | null;

  status: AIConfigurationStatus;

  temperature: number | null;

  maxOutputTokens: number | null;

  timeoutMs: number | null;

  lastValidatedAt: Date | null;

  lastUsedAt: Date | null;

  createdAt: Date;

  updatedAt: Date;
}

export interface AIProviderOption {
  provider: AIProvider;

  label: string;
}

export interface AIConfigurationTestResult {
  success: boolean;

  configurationId: string;

  provider: AIProvider;

  model: string;

  latencyMs: number;

  message: string;

  errorCode?: AIErrorCode;
}

export interface AIConfigurationListResult {
  configurations: AIConfigurationSummary[];

  defaultConfigurationId: string | null;

  aiEnabled: boolean;
}

export interface UpdateAISettingsRequest {
  aiEnabled?: boolean;

  contextSharingEnabled?: boolean;
}