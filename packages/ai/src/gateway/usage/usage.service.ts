import {
  AIError,
  AIErrorCode
} from "../../errors/index.js";

import {
  AIRequestStatus,
  AIUsagePeriod
} from "./usage.types.js";

import type {
  StartAIUsageInput,
  CompleteAIUsageInput,
  FailAIUsageInput,
  AIUsageFilter,
  AIUsageHistoryFilter,
  AIUsageStatistics,
  AIUsageHistory,
  AIUsageRecord
} from "./usage.types.js";

import type {
  IAIUsageRepository
} from "./usage.repository.js";

export class AIUsageService {

  constructor(
    private readonly repository: IAIUsageRepository
  ) {}

  async start(
    input: StartAIUsageInput
  ): Promise<void> {

    await this.repository.start(input);
  }

  async complete(
    input: CompleteAIUsageInput
  ): Promise<boolean> {

    this.validateMetric(input.latencyMs);
    this.validateMetric(input.retryCount);

    this.validateMetric(input.usage.inputTokens);
    this.validateMetric(input.usage.outputTokens);
    this.validateMetric(input.usage.totalTokens);

    return this.repository.complete(input);
  }

  async fail(input: {
    requestId: string;
    userId: string;
    error: unknown;
    latencyMs: number;
    retryCount: number;
  }): Promise<boolean> {

    this.validateMetric(input.latencyMs);
    this.validateMetric(input.retryCount);

    const errorCode =
      input.error instanceof AIError
        ? input.error.code
        : AIErrorCode.UNKNOWN_ERROR;

    const providerStatusCode =
      input.error instanceof AIError
        ? input.error.statusCode
        : undefined;

    return this.repository.fail({
      requestId: input.requestId,
      userId: input.userId,
      status: this.resolveFailureStatus(errorCode),
      errorCode,
      providerStatusCode,
      latencyMs: input.latencyMs,
      retryCount: input.retryCount
    });
  }

  async getRequest(
    userId: string,
    requestId: string
  ): Promise<AIUsageRecord | null> {

    return this.repository.findByRequestId(
      userId,
      requestId
    );
  }

  async getStatistics(
    filter: AIUsageFilter
  ): Promise<AIUsageStatistics> {

    this.validateFilter(filter);

    return this.repository.getStatistics(filter);
  }

  async getHistory(
    filter: AIUsageHistoryFilter
  ): Promise<AIUsageHistory> {

    this.validateFilter(filter);

    const page = filter.page ?? 1;
    const pageSize = filter.pageSize ?? 10;

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 10_000 ||
      !Number.isSafeInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      throw new AIError(
        AIErrorCode.INVALID_REQUEST,
        "Invalid usage history pagination."
      );
    }

    return this.repository.getHistory({
      ...filter,
      page,
      pageSize
    });
  }

  getPeriodFilter(
    userId: string,
    period: AIUsagePeriod,
    now = new Date()
  ): AIUsageFilter {

    const today = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate()
      )
    );

    switch (period) {

      case AIUsagePeriod.TODAY:
        return {
          userId,
          from: today,
          to: now
        };

      case AIUsagePeriod.LAST_7_DAYS:
        return {
          userId,
          from: new Date(
            today.getTime() - 6 * 86_400_000
          ),
          to: now
        };

      case AIUsagePeriod.LAST_30_DAYS:
        return {
          userId,
          from: new Date(
            today.getTime() - 29 * 86_400_000
          ),
          to: now
        };

      case AIUsagePeriod.ALL_TIME:
        return {
          userId,
          to: now
        };

      default:
        throw new AIError(
          AIErrorCode.INVALID_REQUEST,
          "Unsupported usage period."
        );
    }
  }

  private resolveFailureStatus(
    code: AIErrorCode
  ): FailAIUsageInput["status"] {

    switch (code) {

      case AIErrorCode.REQUEST_TIMEOUT:
        return AIRequestStatus.TIMEOUT;

      case AIErrorCode.REQUEST_CANCELLED:
        return AIRequestStatus.CANCELLED;

      case AIErrorCode.RATE_LIMIT_EXCEEDED:
        return AIRequestStatus.RATE_LIMITED;

      default:
        return AIRequestStatus.FAILED;
    }
  }

  private validateMetric(
    value: number | null
  ): void {

    if (value === null) {
      return;
    }

    if (
      !Number.isSafeInteger(value) ||
      value < 0 ||
      value > 2_147_483_647
    ) {
      throw new AIError(
        AIErrorCode.INVALID_RESPONSE,
        "Invalid AI usage metric."
      );
    }
  }

  private validateFilter(
    filter: AIUsageFilter
  ): void {

    if (!filter.userId?.trim()) {
      throw new AIError(
        AIErrorCode.INVALID_REQUEST,
        "User ID is required."
      );
    }

    if (
      (filter.from &&
        !Number.isFinite(filter.from.getTime())) ||

      (filter.to &&
        !Number.isFinite(filter.to.getTime())) ||

      (filter.from &&
        filter.to &&
        filter.from > filter.to)
    ) {
      throw new AIError(
        AIErrorCode.INVALID_REQUEST,
        "Invalid usage date range."
      );
    }
  }
}