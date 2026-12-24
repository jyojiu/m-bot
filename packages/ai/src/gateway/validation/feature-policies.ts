import {
  AIFeature
} from "../../types/index.js";

export interface AIFeaturePolicy {

  maxMessages: number;

  maxInputCharacters: number;

  maxOutputTokens: number;

  maxTimeoutMs: number;

  allowJsonResponse: boolean;
}

export const AI_FEATURE_POLICIES:
  Readonly<Record<AIFeature, AIFeaturePolicy>> = {

  [AIFeature.GENERAL_CHAT]: {

    maxMessages: 50,

    maxInputCharacters: 60_000,

    maxOutputTokens: 8_192,

    maxTimeoutMs: 120_000,

    allowJsonResponse: false
  },

  [AIFeature.TECHNICAL_ASSESSMENT]: {

    maxMessages: 15,

    maxInputCharacters: 40_000,

    maxOutputTokens: 16_384,

    maxTimeoutMs: 180_000,

    allowJsonResponse: true
  },

  [AIFeature.CODING_PRACTICE]: {

    maxMessages: 30,

    maxInputCharacters: 60_000,

    maxOutputTokens: 8_192,

    maxTimeoutMs: 120_000,

    allowJsonResponse: true
  },

  [AIFeature.CODE_REVIEW]: {

    maxMessages: 20,

    maxInputCharacters: 150_000,

    maxOutputTokens: 16_384,

    maxTimeoutMs: 180_000,

    allowJsonResponse: true
  },

  [AIFeature.DEBUGGING]: {

    maxMessages: 30,

    maxInputCharacters: 150_000,

    maxOutputTokens: 16_384,

    maxTimeoutMs: 180_000,

    allowJsonResponse: true
  },

  [AIFeature.LEARNING_ROADMAP]: {

    maxMessages: 15,

    maxInputCharacters: 30_000,

    maxOutputTokens: 16_384,

    maxTimeoutMs: 180_000,

    allowJsonResponse: true
  },

  [AIFeature.MOCK_INTERVIEW]: {

    maxMessages: 50,

    maxInputCharacters: 80_000,

    maxOutputTokens: 8_192,

    maxTimeoutMs: 120_000,

    allowJsonResponse: true
  },

  [AIFeature.CONCEPT_EXPLANATION]: {

    maxMessages: 20,

    maxInputCharacters: 40_000,

    maxOutputTokens: 8_192,

    maxTimeoutMs: 120_000,

    allowJsonResponse: false
  },

  [AIFeature.REVISION]: {

    maxMessages: 20,

    maxInputCharacters: 40_000,

    maxOutputTokens: 8_192,

    maxTimeoutMs: 120_000,

    allowJsonResponse: true
  },

  [AIFeature.RECOMMENDATION]: {

    maxMessages: 15,

    maxInputCharacters: 30_000,

    maxOutputTokens: 4_096,

    maxTimeoutMs: 90_000,

    allowJsonResponse: true
  },

  [AIFeature.CONNECTION_TEST]: {

    maxMessages: 3,

    maxInputCharacters: 2_000,

    maxOutputTokens: 512,

    maxTimeoutMs: 15_000,

    allowJsonResponse: false
  }
};