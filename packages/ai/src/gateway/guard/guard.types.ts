import type {
  AIFeature
} from "../../types/index.js";

export enum AIRequestReservationStatus {

  RESERVED = "RESERVED",

  RELEASED = "RELEASED",

  EXPIRED = "EXPIRED"
}

export enum AIRequestRejectionReason {

  DUPLICATE_REQUEST = "DUPLICATE_REQUEST",

  DAILY_LIMIT_EXCEEDED = "DAILY_LIMIT_EXCEEDED",

  CONCURRENT_LIMIT_EXCEEDED =
    "CONCURRENT_LIMIT_EXCEEDED"
}

export interface AIRequestReservation {

  id: string;

  requestId: string;

  userId: string;

  feature: AIFeature;

  status: AIRequestReservationStatus;

  reservedAt: Date;

  expiresAt: Date;

  releasedAt: Date | null;
}

export interface ReserveAIRequestInput {

  requestId: string;

  userId: string;

  feature: AIFeature;

  dailyRequestLimit: number;

  timeoutMs: number;
}

export interface AtomicReservationInput {

  requestId: string;

  userId: string;

  feature: AIFeature;

  dailyRequestLimit: number;

  concurrentRequestLimit: number;

  reservationDurationMs: number;
}

export type AIRequestReservationResult =

  | {

      allowed: true;

      reservation: AIRequestReservation;
    }

  | {

      allowed: false;

      reason: AIRequestRejectionReason;
    };

export interface AIRequestUsageSnapshot {

  dailyRequests: number;

  dailyRequestLimit: number;

  activeRequests: number;

  concurrentRequestLimit: number;

  resetsAt: Date;
}