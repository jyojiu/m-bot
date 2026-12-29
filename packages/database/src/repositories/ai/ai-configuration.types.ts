import type {
  AIProvider,
  EncryptedCredential
} from "@m-bot/ai";

export interface CreateAIConfigurationInput {
  id: string;
  userId: string;

  name: string;
  provider: AIProvider;
  model: string;

  baseUrl?: string | null;

  credential?: EncryptedCredential | null;
  apiKeyLastFour?: string | null;

  temperature?: number | null;
  maxOutputTokens?: number | null;
  timeoutMs?: number | null;
}

export interface UpdateAIConfigurationInput {
  name?: string;
  model?: string;

  baseUrl?: string | null;

  credential?: EncryptedCredential | null;
  apiKeyLastFour?: string | null;

  temperature?: number | null;
  maxOutputTokens?: number | null;
  timeoutMs?: number | null;
}

export interface UpdateAIPreferenceInput {
  aiEnabled?: boolean;
  contextSharingEnabled?: boolean;
}