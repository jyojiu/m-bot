import type {
  AIProvider,
  AIFeature,
  AITokenUsage,
  AIFinishReason
} from "../../types/index.js";

import type {
  AIErrorCode
} from "../../errors/index.js";

export enum AIRequestStatus {
  PENDING = "PENDING",
  SUCCESS = "SUCCESS",
  FAILED = "FAILED",
  TIMEOUT = "TIMEOUT",
  CANCELLED = "CANCELLED",
  RATE_LIMITED = "RATE_LIMITED"
}

export enum AIUsagePeriod {
  TODAY = "TODAY",
  LAST_7_DAYS = "LAST_7_DAYS",
  LAST_30_DAYS = "LAST_30_DAYS",
  ALL_TIME = "ALL_TIME"
}

export interface StartAIUsageInput {
  requestId: string;
  userId: string;
  configurationId: string;
  provider: AIProvider;
  model: string;
  feature: AIFeature;
}

export interface CompleteAIUsageInput {
  requestId: string;
  userId: string;
  usage: AITokenUsage;
  latencyMs: number;
  finishReason: AIFinishReason;
  retryCount: number;
}

export interface FailAIUsageInput {
  requestId: string;
  userId: string;
  status:
    | AIRequestStatus.FAILED
    | AIRequestStatus.TIMEOUT
    | AIRequestStatus.CANCELLED
    | AIRequestStatus.RATE_LIMITED;

  errorCode: AIErrorCode;
  providerStatusCode?: number;
  latencyMs: number;
  retryCount: number;
}

export interface AIUsageRecord {
  requestId: string;
  userId: string;
  configurationId: string | null;
  provider: AIProvider;
  model: string;
  feature: AIFeature;
  status: AIRequestStatus;

  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;

  latencyMs: number | null;
  retryCount: number;

  errorCode: string | null;
  providerStatusCode: number | null;
  finishReason: string | null;

  startedAt: Date;
  completedAt: Date | null;
}

export interface AIUsageFilter {
  userId: string;
  from?: Date;
  to?: Date;
  provider?: AIProvider;
  feature?: AIFeature;
  configurationId?: string;
}

export interface AIUsageHistoryFilter
  extends AIUsageFilter {

  status?: AIRequestStatus;
  page?: number;
  pageSize?: number;
}

export interface AIUsageMetrics {
  totalRequests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  requestsWithTokenUsage: number;
  averageLatencyMs: number | null;
}

export interface AIProviderUsage
  extends AIUsageMetrics {

  provider: AIProvider;
}

export interface AIFeatureUsage
  extends AIUsageMetrics {

  feature: AIFeature;
}

export interface AIUsageStatistics
  extends AIUsageMetrics {

  successfulRequests: number;
  failedRequests: number;
  pendingRequests: number;
  timedOutRequests: number;
  cancelledRequests: number;
  rateLimitedRequests: number;

  totalRetries: number;
  successRate: number | null;

  providerUsage: AIProviderUsage[];
  featureUsage: AIFeatureUsage[];
}

export interface AIUsageHistory {
  records: AIUsageRecord[];
  totalRecords: number;
  page: number;
  pageSize: number;
  totalPages: number;
}