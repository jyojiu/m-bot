import {
  AIError,
  AIErrorCode
} from "../errors/index.js";

import type {
  AIProvider
} from "../types/index.js";

import {
  AI_DEFAULTS
} from "../constants/index.js";

export interface HttpRequestOptions {
  provider: AIProvider;
  url: string;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface HttpResponse {
  data: unknown;
  statusCode: number;
  latencyMs: number;
}

export class AIHttpClient {

  async request(
    options: HttpRequestOptions
  ): Promise<HttpResponse> {

    const startedAt = Date.now();

    const timeoutSignal = AbortSignal.timeout(
      options.timeoutMs ??
      AI_DEFAULTS.REQUEST_TIMEOUT_MS
    );

    const signal = options.signal
      ? AbortSignal.any([
          options.signal,
          timeoutSignal
        ])
      : timeoutSignal;

    try {

      const response = await fetch(options.url, {
        method: options.method ?? "GET",

        headers: {
          "Content-Type": "application/json",
          ...options.headers
        },

        body: options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,

        signal,

        redirect: "error"
      });

      if (!response.ok) {

        await response.body?.cancel();

        throw this.mapHttpError(
          options.provider,
          response.status
        );
      }

      let data: unknown;

      try {
        data = await response.json();
      } catch (error) {

        if (signal.aborted) {
          throw error;
        }

        throw new AIError(
          AIErrorCode.INVALID_RESPONSE,
          "Provider returned an invalid JSON response.",
          {
            provider: options.provider
          }
        );
      }

      return {
        data,
        statusCode: response.status,
        latencyMs: Date.now() - startedAt
      };

    } catch (error) {

      if (error instanceof AIError) {
        throw error;
      }

      if (options.signal?.aborted) {

        throw new AIError(
          AIErrorCode.REQUEST_CANCELLED,
          "AI request was cancelled.",
          {
            provider: options.provider
          }
        );
      }

      if (timeoutSignal.aborted) {

        throw new AIError(
          AIErrorCode.REQUEST_TIMEOUT,
          "AI provider request timed out.",
          {
            provider: options.provider,
            retryable: false
          }
        );
      }

      throw new AIError(
        AIErrorCode.PROVIDER_UNAVAILABLE,
        "Unable to communicate with AI provider.",
        {
          provider: options.provider,
          retryable: false
        }
      );
    }
  }

  private mapHttpError(
    provider: AIProvider,
    statusCode: number
  ): AIError {

    const options = {
      provider,
      statusCode
    };

    switch (statusCode) {

      case 400:
        return new AIError(
          AIErrorCode.INVALID_CONFIGURATION,
          "Provider rejected the request.",
          options
        );

      case 401:
        return new AIError(
          AIErrorCode.INVALID_API_KEY,
          "Provider rejected the API credentials.",
          options
        );

      case 403:
        return new AIError(
          AIErrorCode.PERMISSION_DENIED,
          "Access to the requested resource was denied.",
          options
        );

      case 404:
        return new AIError(
          AIErrorCode.MODEL_NOT_FOUND,
          "Requested model or resource is unavailable.",
          options
        );

      case 408:
        return new AIError(
          AIErrorCode.REQUEST_TIMEOUT,
          "Provider request timed out.",
          options
        );

      case 429:
        return new AIError(
          AIErrorCode.RATE_LIMIT_EXCEEDED,
          "Provider rate limit or quota exceeded.",
          options
        );

      case 500:
      case 502:
      case 503:
      case 504:
        return new AIError(
          AIErrorCode.PROVIDER_UNAVAILABLE,
          "AI provider is temporarily unavailable.",
          options
        );

      default:
        return new AIError(
          AIErrorCode.UNKNOWN_ERROR,
          "AI provider request failed.",
          options
        );
    }
  }
}

export const aiHttpClient = new AIHttpClient();