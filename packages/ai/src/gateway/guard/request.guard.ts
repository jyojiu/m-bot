import {

  AIError,

  AIErrorCode

} from "../../errors/index.js";

import {

  AI_GUARD_CONSTANTS as CONSTANTS

} from "./guard.constants.js";

import {

  AIRequestRejectionReason

} from "./guard.types.js";

import type {

  ReserveAIRequestInput,

  AIRequestReservation,

  AIRequestUsageSnapshot

} from "./guard.types.js";

import type {

  IAIRequestGuardRepository

} from "./guard.repository.js";

export class AIRequestGuard {

  constructor(

    private readonly repository:
      IAIRequestGuardRepository

  ) {}

  async reserve(

    input: ReserveAIRequestInput

  ): Promise<AIRequestReservation> {

    if (

      !input.userId?.trim() ||

      !input.requestId?.trim()

    ) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        "User ID and request ID are required."
      );
    }

    const dailyRequestLimit =
      this.resolveDailyLimit(
        input.dailyRequestLimit
      );

    const reservationDurationMs =
      this.resolveReservationDuration(
        input.timeoutMs
      );

    const result =
      await this.repository.reserve({

        requestId: input.requestId,

        userId: input.userId,

        feature: input.feature,

        dailyRequestLimit,

        concurrentRequestLimit:

          CONSTANTS
            .MAX_CONCURRENT_REQUESTS_PER_USER,

        reservationDurationMs
      });

    if (result.allowed) {

      return result.reservation;
    }

    switch (result.reason) {

      case AIRequestRejectionReason
        .DUPLICATE_REQUEST:

        throw new AIError(

          AIErrorCode.DUPLICATE_REQUEST,

          "This AI request has already been submitted."
        );

      case AIRequestRejectionReason
        .DAILY_LIMIT_EXCEEDED:

        throw new AIError(

          AIErrorCode.DAILY_LIMIT_EXCEEDED,

          "Your daily AI request limit has been reached."
        );

      case AIRequestRejectionReason
        .CONCURRENT_LIMIT_EXCEEDED:

        throw new AIError(

          AIErrorCode.CONCURRENT_LIMIT_EXCEEDED,

          "You have too many active AI requests. Please wait for an existing request to finish."
        );

      default:

        throw new AIError(

          AIErrorCode.UNKNOWN_ERROR,

          "Unable to reserve AI request."
        );
    }
  }

  async release(

    userId: string,

    requestId: string

  ): Promise<void> {

    await this.repository.release(

      userId,

      requestId
    );
  }

  async getUsage(

    userId: string,

    dailyRequestLimit: number

  ): Promise<AIRequestUsageSnapshot> {

    return this.repository.getUsage(

      userId,

      this.resolveDailyLimit(
        dailyRequestLimit
      ),

      CONSTANTS
        .MAX_CONCURRENT_REQUESTS_PER_USER
    );
  }

  async expireStaleReservations(): Promise<number> {

    return this.repository
      .expireStaleReservations();
  }

  private resolveDailyLimit(
    limit: number
  ): number {

    if (

      !Number.isSafeInteger(limit) ||

      limit <= 0

    ) {

      throw new AIError(

        AIErrorCode.INVALID_CONFIGURATION,

        "Invalid daily AI request limit."
      );
    }

    return Math.min(

      limit,

      CONSTANTS.MAX_DAILY_REQUEST_LIMIT
    );
  }

  private resolveReservationDuration(
    timeoutMs: number
  ): number {

    if (

      !Number.isSafeInteger(timeoutMs) ||

      timeoutMs < 1000 ||

      timeoutMs > 300_000

    ) {

      throw new AIError(

        AIErrorCode.INVALID_REQUEST,

        "Invalid AI request timeout."
      );
    }

    return Math.min(

      CONSTANTS.MAX_RESERVATION_DURATION_MS,

      Math.max(

        CONSTANTS.MIN_RESERVATION_DURATION_MS,

        timeoutMs +
          CONSTANTS.RESERVATION_GRACE_PERIOD_MS
      )
    );
  }
}