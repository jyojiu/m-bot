export enum AIRole {
  SYSTEM = "system",
  USER = "user",
  ASSISTANT = "assistant"
}

export enum AIFeature {
  GENERAL_CHAT = "GENERAL_CHAT",
  TECHNICAL_ASSESSMENT = "TECHNICAL_ASSESSMENT",
  CODING_PRACTICE = "CODING_PRACTICE",
  CODE_REVIEW = "CODE_REVIEW",
  DEBUGGING = "DEBUGGING",
  LEARNING_ROADMAP = "LEARNING_ROADMAP",
  MOCK_INTERVIEW = "MOCK_INTERVIEW",
  CONCEPT_EXPLANATION = "CONCEPT_EXPLANATION",
  REVISION = "REVISION",
  RECOMMENDATION = "RECOMMENDATION",
  CONNECTION_TEST = "CONNECTION_TEST"
}

export interface AIMessage {
  role: AIRole;
  content: string;
}

export interface AIGenerationOptions {
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
  timeoutMs?: number;
  responseFormat?: "text" | "json";
}

export interface AIRequest {
  messages: AIMessage[];
  options?: AIGenerationOptions;
  signal?: AbortSignal;
}

export interface AIGatewayRequest extends AIRequest {

  userId: string;

  feature: AIFeature;

  configurationId?: string;

  requestId?: string;

  developerContext?: string;
}