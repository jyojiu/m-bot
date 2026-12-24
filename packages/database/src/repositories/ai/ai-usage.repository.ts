import {
    AIProvider,
    AIFeature,
    AIRequestStatus
} from "@m-bot/ai";

import type {
    IAIUsageRepository,
    StartAIUsageInput,
    CompleteAIUsageInput,
    FailAIUsageInput,
    AIUsageFilter,
    AIUsageHistoryFilter,
    AIUsageStatistics,
    AIUsageHistory,
    AIUsageRecord,
    AIUsageMetrics
} from "@m-bot/ai";

import type {
    Prisma,
    AIUsageLog
} from "../../generated/prisma/client.js";

import {
    getPrisma
} from "../../client.js";

export class PrismaAIUsageRepository
    implements IAIUsageRepository {

    async start(
        input: StartAIUsageInput
    ): Promise<void> {

        const prisma = getPrisma();

        await prisma.$transaction(async tx => {

            const configuration =
                await tx.userAIConfiguration.findUnique({
                    where: {
                        userId_id: {
                            userId: input.userId,
                            id: input.configurationId
                        }
                    },
                    select: {
                        id: true
                    }
                });

            if (!configuration) {
                throw new Error(
                    "AI configuration ownership validation failed."
                );
            }

            await tx.aIUsageLog.create({
                data: {
                    requestId: input.requestId,
                    userId: input.userId,
                    configurationId: input.configurationId,
                    provider: input.provider,
                    model: input.model,
                    feature: input.feature,
                    status: "PENDING"
                }
            });
        });
    }

    async complete(
        input: CompleteAIUsageInput
    ): Promise<boolean> {

        const result =
            await getPrisma().aIUsageLog.updateMany({

                where: {
                    requestId: input.requestId,
                    userId: input.userId,
                    status: "PENDING"
                },

                data: {
                    status: "SUCCESS",

                    inputTokens: input.usage.inputTokens,
                    outputTokens: input.usage.outputTokens,
                    totalTokens: input.usage.totalTokens,

                    latencyMs: input.latencyMs,
                    finishReason: input.finishReason,
                    retryCount: input.retryCount,

                    completedAt: new Date()
                }
            });

        return result.count === 1;
    }

    async fail(
        input: FailAIUsageInput
    ): Promise<boolean> {

        const result =
            await getPrisma().aIUsageLog.updateMany({

                where: {
                    requestId: input.requestId,
                    userId: input.userId,
                    status: "PENDING"
                },

                data: {
                    status: input.status,
                    errorCode: input.errorCode,

                    providerStatusCode:
                        input.providerStatusCode ?? null,

                    latencyMs: input.latencyMs,
                    retryCount: input.retryCount,

                    completedAt: new Date()
                }
            });

        return result.count === 1;
    }

    async findByRequestId(
        userId: string,
        requestId: string
    ): Promise<AIUsageRecord | null> {

        const record =
            await getPrisma().aIUsageLog.findFirst({

                where: {
                    userId,
                    requestId
                }
            });

        return record
            ? this.mapRecord(record)
            : null;
    }

    async getHistory(
        filter: AIUsageHistoryFilter
    ): Promise<AIUsageHistory> {

        const prisma = getPrisma();

        const page = filter.page ?? 1;
        const pageSize = filter.pageSize ?? 10;

        const where: Prisma.AIUsageLogWhereInput = {

            ...this.buildWhere(filter),

            ...(filter.status && {
                status: filter.status
            })
        };

        const [records, totalRecords] =
            await prisma.$transaction([

                prisma.aIUsageLog.findMany({

                    where,

                    skip: (page - 1) * pageSize,

                    take: pageSize,

                    orderBy: [
                        { createdAt: "desc" },
                        { id: "desc" }
                    ]
                }),

                prisma.aIUsageLog.count({
                    where
                })

            ], {
                isolationLevel: "RepeatableRead"
            });

        return {
            records: records.map(
                record => this.mapRecord(record)
            ),

            totalRecords,

            page,

            pageSize,

            totalPages:
                Math.ceil(totalRecords / pageSize)
        };
    }

    private mapRecord(
        record: AIUsageLog
    ): AIUsageRecord {

        return {
            requestId: record.requestId,
            userId: record.userId,
            configurationId: record.configurationId,

            provider: AIProvider[record.provider],
            model: record.model,
            feature: AIFeature[record.feature],
            status: AIRequestStatus[record.status],

            inputTokens: record.inputTokens,
            outputTokens: record.outputTokens,
            totalTokens: record.totalTokens,

            latencyMs: record.latencyMs,
            retryCount: record.retryCount,

            errorCode: record.errorCode,
            providerStatusCode: record.providerStatusCode,
            finishReason: record.finishReason,

            startedAt: record.startedAt,
            completedAt: record.completedAt
        };
    }

    private buildWhere(
        filter: AIUsageFilter
    ): Prisma.AIUsageLogWhereInput {

        return {
            userId: filter.userId,

            ...(filter.provider && {
                provider: filter.provider
            }),

            ...(filter.feature && {
                feature: filter.feature
            }),

            ...(filter.configurationId && {
                configurationId: filter.configurationId
            }),

            ...((filter.from || filter.to) && {
                createdAt: {
                    ...(filter.from && {
                        gte: filter.from
                    }),

                    ...(filter.to && {
                        lt: filter.to
                    })
                }
            })
        };
    }
    async getStatistics(
        filter: AIUsageFilter
    ): Promise<AIUsageStatistics> {

        const prisma = getPrisma();

        const where = this.buildWhere(filter);

        const [
            aggregate,
            statuses,
            providers,
            features
        ] = await prisma.$transaction([

            prisma.aIUsageLog.aggregate({

                where,

                _count: {
                    _all: true,
                    totalTokens: true
                },

                _sum: {
                    inputTokens: true,
                    outputTokens: true,
                    totalTokens: true,
                    retryCount: true
                },

                _avg: {
                    latencyMs: true
                }
            }),

            prisma.aIUsageLog.groupBy({

                by: ["status"],

                where,

                _count: {
                    _all: true
                },

                orderBy: {
                    status: "asc"
                }
            }),

            prisma.aIUsageLog.groupBy({

                by: ["provider"],

                where,

                _count: {
                    _all: true,
                    totalTokens: true
                },

                _sum: {
                    inputTokens: true,
                    outputTokens: true,
                    totalTokens: true
                },

                _avg: {
                    latencyMs: true
                },

                orderBy: {
                    provider: "asc"
                }
            }),

            prisma.aIUsageLog.groupBy({

                by: ["feature"],

                where,

                _count: {
                    _all: true,
                    totalTokens: true
                },

                _sum: {
                    inputTokens: true,
                    outputTokens: true,
                    totalTokens: true
                },

                _avg: {
                    latencyMs: true
                },

                orderBy: {
                    feature: "asc"
                }
            })

        ], {
            isolationLevel: "RepeatableRead"
        });

        const getStatusCount = (
            status: AIRequestStatus
        ): number => {

            const count = statuses.find(
                item => item.status === status
            )?._count;

            if (
                typeof count === "object" &&
                count !== null
            ) {
                return count._all ?? 0;
            }

            return 0;
        };

        const successfulRequests =
            getStatusCount(AIRequestStatus.SUCCESS);

        const pendingRequests =
            getStatusCount(AIRequestStatus.PENDING);

        const totalRequests =
            aggregate._count._all;

        const completedRequests =
            totalRequests - pendingRequests;

        return {
            ...this.mapMetrics(aggregate),

            successfulRequests,

            pendingRequests,

            failedRequests:
                getStatusCount(AIRequestStatus.FAILED),

            timedOutRequests:
                getStatusCount(AIRequestStatus.TIMEOUT),

            cancelledRequests:
                getStatusCount(AIRequestStatus.CANCELLED),

            rateLimitedRequests:
                getStatusCount(AIRequestStatus.RATE_LIMITED),

            totalRetries:
                aggregate._sum.retryCount ?? 0,

            successRate:
                completedRequests > 0
                    ? successfulRequests / completedRequests * 100
                    : null,

            providerUsage: providers.map(item => ({
                provider: AIProvider[item.provider],
                ...this.mapMetrics(item)
            })),

            featureUsage: features.map(item => ({
                feature: AIFeature[item.feature],
                ...this.mapMetrics(item)
            }))
        };
    }
private mapMetrics(data: {
  _count?: true | {
    _all?: number;
    totalTokens?: number;
  };

  _sum?: {
    inputTokens?: number | null;
    outputTokens?: number | null;
    totalTokens?: number | null;
  } | null;

  _avg?: {
    latencyMs?: number | null;
  } | null;

}): AIUsageMetrics {

  const count =
    typeof data._count === "object" &&
    data._count !== null
      ? data._count
      : undefined;

  const averageLatency = data._avg?.latencyMs;

  return {
    totalRequests:
      count?._all ?? 0,

    inputTokens:
      data._sum?.inputTokens ?? 0,

    outputTokens:
      data._sum?.outputTokens ?? 0,

    totalTokens:
      data._sum?.totalTokens ?? 0,

    requestsWithTokenUsage:
      count?.totalTokens ?? 0,

    averageLatencyMs:
      averageLatency == null
        ? null
        : Math.round(averageLatency)
  };
}
}

export const aiUsageRepository =
  new PrismaAIUsageRepository();