import {

  AIGatewayService,

  AIConfigurationResolver,

  AIRequestGuard,

  AIUsageService,

  EncryptionKeyManager,

  EncryptionService,

  aiRequestValidator,

  providerRegistry

} from "@m-bot/ai";

import type {

  IAIGatewayLogger

} from "@m-bot/ai";

import {

  aiConfigurationRepository,

  aiRequestGuardRepository,
  aiUsageRepository

} from "@m-bot/database";

export interface AIContainer {
  gateway: AIGatewayService;

  requestGuard: AIRequestGuard;

  usageService: AIUsageService;

  encryptionService: EncryptionService;
}

let container: AIContainer | undefined;

export function getAIContainer(): AIContainer {

  if (container) {

    return container;
  }

  // Credential security.

  const keyManager =
    new EncryptionKeyManager();

  const encryptionService =
    new EncryptionService(keyManager);

  // Configuration resolver.

  const configurationResolver =
    new AIConfigurationResolver(

      aiConfigurationRepository,

      encryptionService,

      providerRegistry
    );

  // Request guard.

  const requestGuard =
    new AIRequestGuard(

      aiRequestGuardRepository
    );

  // Usage service.

  const usageService =
    new AIUsageService(

      aiUsageRepository
    );

  // Metadata-only operational logger.

  const logger: IAIGatewayLogger = {

    warn(entry) {

      console.warn("[AI Gateway]", {

        event: entry.event,

        requestId: entry.requestId,

        errorCode: entry.errorCode
      });
    }
  };

  // Central gateway.

  const gateway =
    new AIGatewayService({

      validator: aiRequestValidator,

      configurationResolver,

      configurationRepository:
        aiConfigurationRepository,

      requestGuard,

      usageService,

      providerRegistry,

      logger
    });

  container = {

    gateway,

    requestGuard,

    usageService,

    encryptionService
  };

  return container;
}

export function getAIGateway(): AIGatewayService {

  return getAIContainer().gateway;
}

export function getAIEncryptionService(): EncryptionService {
  return getAIContainer().encryptionService;
}