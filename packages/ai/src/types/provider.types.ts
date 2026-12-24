export enum AIProvider {
  OPENAI = "OPENAI",
  GOOGLE = "GOOGLE",
  ANTHROPIC = "ANTHROPIC",
  GROQ = "GROQ",
  DEEPSEEK = "DEEPSEEK",
  OPENROUTER = "OPENROUTER",
  MISTRAL = "MISTRAL",
  OLLAMA = "OLLAMA",
  CUSTOM = "CUSTOM"
}

export interface AIProviderConfig {
  provider: AIProvider;
  model: string;
  apiKey?: string;
  baseUrl?: string;
}

export interface AIProviderCapabilities {
  textGeneration: boolean;
  structuredOutput: boolean;
  streaming: boolean;
  vision: boolean;
  toolCalling: boolean;
  embeddings: boolean;
  modelDiscovery: boolean;
}

export interface AIModel {
  id: string;
  name: string;
  provider: AIProvider;
  description?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
}

export interface AIConnectionResult {
  success: boolean;
  provider: AIProvider;
  model: string;
  latencyMs: number;
  message?: string;
}