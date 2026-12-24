import type {
  StoredAIConfiguration,
  StoredAIPreference
} from "./configuration.types.js";

export interface IAIConfigurationRepository {

  getUserPreferences(
    userId: string
  ): Promise<StoredAIPreference | null>;

  getConfiguration(
    userId: string,
    configurationId: string
  ): Promise<StoredAIConfiguration | null>;

  updateLastUsedAt(
    userId: string,
    configurationId: string,
    usedAt: Date
  ): Promise<void>;
}