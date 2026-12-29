import { AIProvider } from "@m-bot/ai";

export const AI_CONFIGURATION_LIMITS = {
  MAX_CONFIGURATIONS_PER_USER: 10,

  MIN_NAME_LENGTH: 2,
  MAX_NAME_LENGTH: 50,

  MAX_MODEL_LENGTH: 200,

  MIN_API_KEY_LENGTH: 1,
  MAX_API_KEY_LENGTH: 2048,

  MIN_TEMPERATURE: 0,
  MAX_TEMPERATURE: 2,

  MIN_OUTPUT_TOKENS: 1,
  MAX_OUTPUT_TOKENS: 16384,

  MIN_TIMEOUT_MS: 5000,
  MAX_TIMEOUT_MS: 120000,

  CONNECTION_TEST_TIMEOUT_MS: 15000,

  CONNECTION_TEST_MAX_TOKENS: 512
} as const;

export const AI_PROVIDER_LABELS:
  Readonly<Record<AIProvider, string>> = {

  [AIProvider.OPENAI]: "OpenAI",

  [AIProvider.GOOGLE]: "Google Gemini",

  [AIProvider.ANTHROPIC]: "Anthropic",

  [AIProvider.GROQ]: "Groq",

  [AIProvider.DEEPSEEK]: "DeepSeek",

  [AIProvider.OPENROUTER]: "OpenRouter",

  [AIProvider.MISTRAL]: "Mistral AI",

  [AIProvider.OLLAMA]: "Ollama",

  [AIProvider.CUSTOM]: "Custom Provider"
};

export const AI_CUSTOM_ID_PREFIX = "ai";

export const AI_CONFIGURATION_ACTIONS = [
  "select",
  "update",
  "remove",
  "enable",
  "disable"
] as const;

export type AIConfigurationAction =
  typeof AI_CONFIGURATION_ACTIONS[number];

export const AI_CONFIGURATION_ACTION_LABELS:
  Readonly<Record<AIConfigurationAction, string>> = {

  select: "Select AI Configuration",

  update: "Update AI Configuration",

  remove: "Remove AI Configuration",

  enable: "Enable AI Configuration",

  disable: "Disable AI Configuration"
};

export const AI_UI_COLORS = {
  PRIMARY: 0x5865F2,

  SUCCESS: 0x57F287,

  WARNING: 0xFEE75C,

  ERROR: 0xED4245,

  SECONDARY: 0x99AAB5
} as const;

export const AI_MODAL_FIELDS = {
  NAME: "configuration_name",

  MODEL: "model_id",

  API_KEY: "api_key"
} as const;

export const AI_STATUS_LABELS = {
  PENDING_VALIDATION: "Pending validation",

  ACTIVE: "Verified",

  INVALID: "Invalid configuration",

  DISABLED: "Disabled"
} as const;