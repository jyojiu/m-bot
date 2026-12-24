import {

  AIRequestRejectionReason,

  AIRequestReservationStatus,

  AIFeature

} from "@m-bot/ai";

import type {

  IAIRequestGuardRepository,

  AtomicReservationInput,

  AIRequestReservationResult,

  AIRequestUsageSnapshot

} from "@m-bot/ai";

import {

  Prisma

} from "../../generated/prisma/client.js";

import {

  getPrisma

} from "../../client.js";

export class PrismaAIRequestGuardRepository
  implements IAIRequestGuardRepository {

  private getUtcDayWindow(now: Date) {

    const start = new Date(

      Date.UTC(

        now.getUTCFullYear(),

        now.getUTCMonth(),

        now.getUTCDate()
      )
    );

    const end = new Date(

      start.getTime() +
        24 * 60 * 60 * 1000
    );

    return { start, end };
  }

  async reserve(

    input: AtomicReservationInput

  ): Promise<AIRequestReservationResult> {

    const prisma = getPrisma();

    try {

      return await prisma.$transaction(

        async (tx): Promise<
          AIRequestReservationResult
        > => {

          // Serialize admission for this user.

          const lockKey =
            `tars:ai:${input.userId}`;

          await tx.$queryRaw`

            SELECT 1 AS locked

            FROM pg_advisory_xact_lock(

              hashtextextended(${lockKey}, 0)

            )
          `;

          // Use database time after acquiring lock.

          const rows = await tx.$queryRaw<
            { now: Date }[]
          >`

            SELECT clock_timestamp() AS now
          `;

          const now = rows[0]?.now;

          if (!now) {

            throw new Error(
              "Unable to resolve database time."
            );
          }

          const { start, end } =
            this.getUtcDayWindow(now);

          // Mark expired reservations.

          await tx.aIRequestReservation.updateMany({

            where: {

              userId: input.userId,

              status: "RESERVED",

              expiresAt: {

                lte: now
              }
            },

            data: {

              status: "EXPIRED",

              releasedAt: now
            }
          });

          // Prevent duplicate execution.

          const existing =
            await tx.aIRequestReservation.findUnique({

              where: {

                requestId: input.requestId
              },

              select: {

                id: true
              }
            });

          if (existing) {

            return {

              allowed: false,

              reason:
                AIRequestRejectionReason
                  .DUPLICATE_REQUEST
            };
          }

          // Count all admitted requests today.

          const dailyRequests =
            await tx.aIRequestReservation.count({

              where: {

                userId: input.userId,

                reservedAt: {

                  gte: start,

                  lt: end
                }
              }
            });

          if (

            dailyRequests >=
            input.dailyRequestLimit

          ) {

            return {

              allowed: false,

              reason:
                AIRequestRejectionReason
                  .DAILY_LIMIT_EXCEEDED
            };
          }

          // Count currently active requests.

          const activeRequests =
            await tx.aIRequestReservation.count({

              where: {

                userId: input.userId,

                status: "RESERVED",

                expiresAt: {

                  gt: now
                }
              }
            });

          if (

            activeRequests >=
            input.concurrentRequestLimit

          ) {

            return {

              allowed: false,

              reason:
                AIRequestRejectionReason
                  .CONCURRENT_LIMIT_EXCEEDED
            };
          }

          // Reserve request before provider execution.

          const reservation =
            await tx.aIRequestReservation.create({

              data: {

                requestId: input.requestId,

                userId: input.userId,

                feature: input.feature,

                status: "RESERVED",

                reservedAt: now,

                expiresAt: new Date(

                  now.getTime() +

                  input.reservationDurationMs
                )
              }
            });

          return {

            allowed: true,

            reservation: {

              ...reservation,

              feature:
                AIFeature[reservation.feature],

              status:
                AIRequestReservationStatus[
                  reservation.status
                ]
            }
          };
        },

        {

          isolationLevel:

            Prisma.TransactionIsolationLevel
              .ReadCommitted,

          maxWait: 5000,

          timeout: 10000
        }
      );

    } catch (error) {

      // Protect against duplicate IDs submitted
      // simultaneously by different users.

      if (

        error instanceof
          Prisma.PrismaClientKnownRequestError &&

        error.code === "P2002"

      ) {

        const existing =
          await prisma.aIRequestReservation.findUnique({

            where: {

              requestId: input.requestId
            },

            select: {

              id: true
            }
          });

        if (existing) {

          return {

            allowed: false,

            reason:
              AIRequestRejectionReason
                .DUPLICATE_REQUEST
          };
        }
      }

      throw error;
    }
  }

  async release(

    userId: string,

    requestId: string

  ): Promise<void> {

    const prisma = getPrisma();

    await prisma.aIRequestReservation.updateMany({

      where: {

        userId,

        requestId,

        status: "RESERVED"
      },

      data: {

        status: "RELEASED",

        releasedAt: new Date()
      }
    });
  }

  async getUsage(

    userId: string,

    dailyRequestLimit: number,

    concurrentRequestLimit: number

  ): Promise<AIRequestUsageSnapshot> {

    const prisma = getPrisma();

    return prisma.$transaction(

      async tx => {

        const rows = await tx.$queryRaw<
          { now: Date }[]
        >`

          SELECT clock_timestamp() AS now
        `;

        const now = rows[0]?.now;

        if (!now) {

          throw new Error(
            "Unable to resolve database time."
          );
        }

        const { start, end } =
          this.getUtcDayWindow(now);

        const dailyRequests =
          await tx.aIRequestReservation.count({

            where: {

              userId,

              reservedAt: {

                gte: start,

                lt: end
              }
            }
          });

        const activeRequests =
          await tx.aIRequestReservation.count({

            where: {

              userId,

              status: "RESERVED",

              expiresAt: {

                gt: now
              }
            }
          });

        return {

          dailyRequests,

          dailyRequestLimit,

          activeRequests,

          concurrentRequestLimit,

          resetsAt: end
        };
      },

      {

        isolationLevel:

          Prisma.TransactionIsolationLevel
            .RepeatableRead
      }
    );
  }

  async expireStaleReservations(): Promise<number> {

    const prisma = getPrisma();

    return prisma.$executeRaw`

      UPDATE "AIRequestReservation"

      SET

        "status" =
          'EXPIRED'::"AIRequestReservationStatus",

        "releasedAt" =
          CURRENT_TIMESTAMP AT TIME ZONE 'UTC'

      WHERE

        "status" =
          'RESERVED'::"AIRequestReservationStatus"

        AND "expiresAt" <=
          CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
    `;
  }
}

export const aiRequestGuardRepository =
  new PrismaAIRequestGuardRepository();