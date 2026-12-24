import type {

  AtomicReservationInput,

  AIRequestReservationResult,

  AIRequestUsageSnapshot

} from "./guard.types.js";

export interface IAIRequestGuardRepository {

  reserve(
    input: AtomicReservationInput
  ): Promise<AIRequestReservationResult>;

  release(

    userId: string,

    requestId: string

  ): Promise<void>;

  getUsage(

    userId: string,

    dailyRequestLimit: number,

    concurrentRequestLimit: number

  ): Promise<AIRequestUsageSnapshot>;

  expireStaleReservations(): Promise<number>;
}