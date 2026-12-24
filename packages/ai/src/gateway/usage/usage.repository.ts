import type {
  StartAIUsageInput,
  CompleteAIUsageInput,
  FailAIUsageInput,
  AIUsageFilter,
  AIUsageStatistics,
  AIUsageHistoryFilter,
  AIUsageHistory,
  AIUsageRecord
} from "./usage.types.js";

export interface IAIUsageRepository {

  start(
    input: StartAIUsageInput
  ): Promise<void>;

  complete(
    input: CompleteAIUsageInput
  ): Promise<boolean>;

  fail(
    input: FailAIUsageInput
  ): Promise<boolean>;

  findByRequestId(
    userId: string,
    requestId: string
  ): Promise<AIUsageRecord | null>;

  getStatistics(
    filter: AIUsageFilter
  ): Promise<AIUsageStatistics>;

  getHistory(
    filter: AIUsageHistoryFilter
  ): Promise<AIUsageHistory>;
}