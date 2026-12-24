import type {
  AIProvider
} from "../types/index.js";

export enum AIErrorCode {
  CONFIGURATION_NOT_FOUND = "CONFIGURATION_NOT_FOUND",
  INVALID_CONFIGURATION = "INVALID_CONFIGURATION",
  PROVIDER_NOT_SUPPORTED = "PROVIDER_NOT_SUPPORTED",
  INVALID_API_KEY = "INVALID_API_KEY",
  MODEL_NOT_FOUND = "MODEL_NOT_FOUND",
  PERMISSION_DENIED = "PERMISSION_DENIED",
  INSUFFICIENT_QUOTA = "INSUFFICIENT_QUOTA",
  RATE_LIMIT_EXCEEDED = "RATE_LIMIT_EXCEEDED",
  REQUEST_TIMEOUT = "REQUEST_TIMEOUT",
  REQUEST_CANCELLED = "REQUEST_CANCELLED",
  CONTEXT_LENGTH_EXCEEDED = "CONTEXT_LENGTH_EXCEEDED",
  INVALID_RESPONSE = "INVALID_RESPONSE",
  VALIDATION_FAILED = "VALIDATION_FAILED",
  CONTENT_FILTERED = "CONTENT_FILTERED",
  PROVIDER_UNAVAILABLE = "PROVIDER_UNAVAILABLE",
  ENCRYPTION_FAILED = "ENCRYPTION_FAILED",
  DECRYPTION_FAILED = "DECRYPTION_FAILED",
  UNKNOWN_ERROR = "UNKNOWN_ERROR",
  AI_DISABLED = "AI_DISABLED",

CONFIGURATION_INACTIVE = "CONFIGURATION_INACTIVE",

DEFAULT_CONFIGURATION_NOT_SET =
  "DEFAULT_CONFIGURATION_NOT_SET",

CREDENTIAL_NOT_FOUND = "CREDENTIAL_NOT_FOUND",

DAILY_LIMIT_EXCEEDED = "DAILY_LIMIT_EXCEEDED",

CONCURRENT_LIMIT_EXCEEDED =
  "CONCURRENT_LIMIT_EXCEEDED",

INVALID_REQUEST = "INVALID_REQUEST",

DUPLICATE_REQUEST = "DUPLICATE_REQUEST"
}

export interface AIErrorOptions {
  provider?: AIProvider;
  statusCode?: number;
  retryable?: boolean;
  retryAfterMs?: number;
}

export class AIError extends Error {

  public readonly code: AIErrorCode;
  public readonly provider?: AIProvider;
  public readonly statusCode?: number;
  public readonly retryable: boolean;
  public readonly retryAfterMs?: number;

  constructor(
    code: AIErrorCode,
    message: string,
    options: AIErrorOptions = {}
  ) {
    super(message);

    this.name = "AIError";
    this.code = code;
    this.provider = options.provider;
    this.statusCode = options.statusCode;
    this.retryable = options.retryable ?? false;
    this.retryAfterMs = options.retryAfterMs;
  }
}