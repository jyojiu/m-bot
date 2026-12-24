import type {
  AIConfigurationResolver,
  IAIConfigurationRepository
} from "./configuration/index.js";

import type {
  AIRequestValidator
} from "./validation/index.js";

import type {
  AIRequestGuard
} from "./guard/index.js";

import type {
  AIUsageService
} from "./usage/index.js";

import type {
  AIProviderRegistry
} from "../providers/index.js";

export enum AIGatewayEvent {
  USAGE_START_FAILED = "USAGE_START_FAILED",

  USAGE_COMPLETION_FAILED = "USAGE_COMPLETION_FAILED",

  USAGE_FAILURE_UPDATE_FAILED = "USAGE_FAILURE_UPDATE_FAILED",

  RESERVATION_RELEASE_FAILED = "RESERVATION_RELEASE_FAILED",

  CONFIGURATION_UPDATE_FAILED = "CONFIGURATION_UPDATE_FAILED"
}

export interface AIGatewayLogEntry {
  event: AIGatewayEvent;
  requestId: string;
  errorCode?: string;
}

export interface IAIGatewayLogger {
  warn(entry: AIGatewayLogEntry): void;
}

export interface AIGatewayDependencies {
  validator: AIRequestValidator;

  configurationResolver: AIConfigurationResolver;

  configurationRepository: IAIConfigurationRepository;

  requestGuard: AIRequestGuard;

  usageService: AIUsageService;

  providerRegistry: AIProviderRegistry;

  logger?: IAIGatewayLogger;
}