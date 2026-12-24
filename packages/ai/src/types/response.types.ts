import type { AIProvider } from "./provider.types.js";

export enum AIFinishReason {
  STOP = "STOP",
  LENGTH = "LENGTH",
  CONTENT_FILTER = "CONTENT_FILTER",
  TOOL_CALL = "TOOL_CALL",
  UNKNOWN = "UNKNOWN"
}

export interface AITokenUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
}

export interface AIResponse<T = string> {
  requestId: string;

  provider: AIProvider;
  model: string;

  content: T;

  usage: AITokenUsage;

  finishReason: AIFinishReason;

  latencyMs: number;

  createdAt: Date;
}