import { performance } from "node:perf_hooks";

import {
  AIError,
  AIErrorCode
} from "../errors/index.js";

import {
  AI_DEFAULTS
} from "../constants/index.js";

import type {
  AIGatewayRequest,
  AIResponse
} from "../types/index.js";

import type {
  AIRequestReservation
} from "./guard/index.js";

import {
  AIGatewayEvent
} from "./gateway.types.js";

import type {
  AIGatewayDependencies
} from "./gateway.types.js";

import {
  AIFeature,
  AIRole
} from "../types/index.js";

export class AIGatewayService {

  constructor(
    private readonly dependencies: AIGatewayDependencies
  ) { }

  async generate(
    input: AIGatewayRequest
  ): Promise<AIResponse<string>> {

    const {
      validator,
      configurationResolver,
      configurationRepository,
      requestGuard,
      usageService,
      providerRegistry
    } = this.dependencies;

    // 1. Validate incoming request.

    const request = validator.validate(input);

    let reservation: AIRequestReservation | undefined;

    let usageStarted = false;

    let providerStartedAt: number | undefined;

    try {

      // 2. Resolve user configuration.

      const configuration =
        await configurationResolver.resolve({

          userId: request.userId,

          feature: request.feature,

          configurationId: request.configurationId,

          options: request.options
        });

      // Prepare provider messages.

      let providerMessages =
        request.messages;

      // Only attach developer context when the user
      // has provided context-sharing consent.

      if (

        request.developerContext &&

        configuration.contextSharingEnabled

      ) {

        const contextMessage = [

          "Developer profile context:",

          "Use this information only to personalize technical explanations.",

          request.developerContext

        ].join("\n");

        const [firstMessage, ...remainingMessages] =
          request.messages;

        if (
          firstMessage?.role === AIRole.SYSTEM
        ) {

          providerMessages = [

            {
              role: AIRole.SYSTEM,

              content:
                `${firstMessage.content}\n\n${contextMessage}`
            },

            ...remainingMessages
          ];

        } else {

          providerMessages = [

            {
              role: AIRole.SYSTEM,

              content: contextMessage
            },

            ...request.messages
          ];
        }

        // Validate the final message payload, including
        // the additional personalization context.

        providerMessages =
          validator.validate({

            ...request,

            messages: providerMessages,

            developerContext: undefined

          }).messages;
      }
      // 3. Validate final generation options.

      const options = validator.validateOptions(

        request.feature,

        configuration.options
      );

      validator.validateCancellation(
        request.signal
      );

      // 4. Resolve provider adapter.

      const provider = providerRegistry.get(

        configuration.providerConfig.provider
      );

      const capabilities = provider.getCapabilities(

        configuration.providerConfig.model
      );

      if (!capabilities.textGeneration) {

        throw new AIError(

          AIErrorCode.INVALID_CONFIGURATION,

          "Selected model does not support text generation."
        );
      }

      // 5. Reserve request.

      reservation = await requestGuard.reserve({

        requestId: request.requestId,

        userId: request.userId,

        feature: request.feature,

        dailyRequestLimit:
          configuration.dailyRequestLimit,

        timeoutMs:
          options.timeoutMs ??
          AI_DEFAULTS.REQUEST_TIMEOUT_MS
      });

      validator.validateCancellation(
        request.signal
      );

      // 6. Create pending usage record.

      try {

        await usageService.start({

          requestId: request.requestId,

          userId: request.userId,

          configurationId:
            configuration.configurationId,

          provider:
            configuration.providerConfig.provider,

          model:
            configuration.providerConfig.model,

          feature: request.feature
        });

        usageStarted = true;

      } catch (error) {

        this.logWarning(

          AIGatewayEvent.USAGE_START_FAILED,

          request.requestId,

          error
        );

        throw new AIError(

          AIErrorCode.UNKNOWN_ERROR,

          "Unable to initialize AI request tracking."
        );
      }

      validator.validateCancellation(
        request.signal
      );

      // 7. Execute provider.

      providerStartedAt = performance.now();

      const providerResponse =
        await provider.generate(

          configuration.providerConfig,

          {
            messages: providerMessages,
            options,
            signal: request.signal
          }
        );

      // Use gateway request ID as the canonical ID.

      const response: AIResponse<string> = {

        ...providerResponse,

        requestId: request.requestId
      };

      // 8. Finalize successful usage.

      await this.runBestEffort(

        AIGatewayEvent.USAGE_COMPLETION_FAILED,

        request.requestId,

        async () => {

          const updated =
            await usageService.complete({

              requestId: request.requestId,

              userId: request.userId,

              usage: response.usage,

              latencyMs: response.latencyMs,

              finishReason: response.finishReason,

              retryCount: 0
            });

          if (!updated) {

            throw new Error(
              "Usage record was not finalized."
            );
          }
        }
      );

      // 9. Update configuration last-used timestamp.

      // 9. Update configuration last-used timestamp.

      if (
        request.feature !== AIFeature.CONNECTION_TEST
      ) {

        await this.runBestEffort(

          AIGatewayEvent.CONFIGURATION_UPDATE_FAILED,

          request.requestId,

          () => configurationRepository.updateLastUsedAt(

            request.userId,

            configuration.configurationId,

            new Date()
          )
        );
      }

      return response;

    } catch (error) {

      const normalizedError =
        this.normalizeError(error);

      // Record failure only if usage was initialized.

      if (usageStarted) {

        const latencyMs =
          providerStartedAt === undefined

            ? 0

            : Math.max(
              0,
              Math.round(
                performance.now() -
                providerStartedAt
              )
            );

        await this.runBestEffort(

          AIGatewayEvent.USAGE_FAILURE_UPDATE_FAILED,

          request.requestId,

          async () => {

            const updated =
              await usageService.fail({

                requestId: request.requestId,

                userId: request.userId,

                error: normalizedError,

                latencyMs,

                retryCount: 0
              });

            if (!updated) {

              throw new Error(
                "Usage failure was not finalized."
              );
            }
          }
        );
      }

      throw normalizedError;

    } finally {

      // Release only a reservation acquired
      // by this invocation.

      if (reservation) {

        const {
          userId,
          requestId
        } = reservation;

        await this.runBestEffort(

          AIGatewayEvent.RESERVATION_RELEASE_FAILED,

          requestId,

          () => requestGuard.release(

            userId,

            requestId
          )
        );
      }
    }
  }

  private normalizeError(
    error: unknown
  ): AIError {

    if (error instanceof AIError) {

      return error;
    }

    return new AIError(

      AIErrorCode.UNKNOWN_ERROR,

      "An unexpected error occurred while processing the AI request."
    );
  }

  private async runBestEffort(

    event: AIGatewayEvent,

    requestId: string,

    operation: () => Promise<unknown>

  ): Promise<void> {

    try {

      await operation();

    } catch (error) {

      this.logWarning(

        event,

        requestId,

        error
      );
    }
  }

  private logWarning(

    event: AIGatewayEvent,

    requestId: string,

    error: unknown

  ): void {

    try {

      this.dependencies.logger?.warn({

        event,

        requestId,

        errorCode:
          error instanceof AIError
            ? error.code
            : AIErrorCode.UNKNOWN_ERROR
      });

    } catch {

      // Logging failures must never interrupt
      // request execution or cleanup.
    }
  }
}