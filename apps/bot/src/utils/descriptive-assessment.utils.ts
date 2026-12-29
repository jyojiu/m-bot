
import {

  AIError,

  AIErrorCode

} from "@m-bot/ai";

import type {

  GeneratedDescriptiveQuestion,

  DescriptiveEvaluation

} from "@m-bot/database";

import {

  ASSESSMENT_CONSTANTS,

  DESCRIPTIVE_ASSESSMENT_CONSTANTS as LIMITS

} from "../constants/index.js";


function invalidResponse(): never {

  throw new AIError(

    AIErrorCode.INVALID_RESPONSE,

    "The AI returned invalid descriptive assessment data."
  );
}


function parseJson(
  content: string
): Record<string, unknown> {

  const trimmed =
    content.trim();

  const fenced =
    trimmed.match(
      /^```(?:json)?\s*([\s\S]*?)\s*```$/i
    );

  let parsed: unknown;

  try {

    parsed =
      JSON.parse(
        fenced?.[1] ?? trimmed
      );

  } catch {

    return invalidResponse();
  }

  if (

    !parsed ||

    typeof parsed !== "object" ||

    Array.isArray(parsed)

  ) {

    return invalidResponse();
  }

  return parsed as Record<string, unknown>;
}


function readString(

  value: unknown,

  maxLength: number

): string {

  if (typeof value !== "string") {

    return invalidResponse();
  }

  const text =
    value.trim();

  if (

    text.length === 0 ||

    text.length > maxLength

  ) {

    return invalidResponse();
  }

  return text;
}


export function parseDescriptiveQuestion(
  content: string
): GeneratedDescriptiveQuestion {

  const data =
    parseJson(content);

  if (

    !Array.isArray(data.rubric) ||

    data.rubric.length !==
      LIMITS.RUBRIC_CRITERIA_COUNT

  ) {

    return invalidResponse();
  }

  const rubric =
    data.rubric.map(item =>

      readString(

        item,

        LIMITS.MAX_RUBRIC_CRITERION_LENGTH
      )
    );

  if (

    new Set(
      rubric.map(item =>
        item.toLowerCase()
      )
    ).size !== LIMITS.RUBRIC_CRITERIA_COUNT

  ) {

    return invalidResponse();
  }

  return {

    concept:
      readString(

        data.concept,

        ASSESSMENT_CONSTANTS.MAX_CONCEPT_LENGTH
      ),

    question:
      readString(

        data.question,

        ASSESSMENT_CONSTANTS.MAX_QUESTION_LENGTH
      ),

    options: [],

    correctIndex: null,

    explanation:
      readString(

        data.referenceAnswer,

        LIMITS.MAX_REFERENCE_ANSWER_LENGTH
      ),

    rubric
  };
}


export function parseDescriptiveEvaluation(
  content: string
): DescriptiveEvaluation {

  const data =
    parseJson(content);

  if (

    !Array.isArray(data.rubricScores) ||

    data.rubricScores.length !==
      LIMITS.RUBRIC_CRITERIA_COUNT

  ) {

    return invalidResponse();
  }

  const rubricScores: number[] = [];

  for (const value of data.rubricScores) {

    if (

      typeof value !== "number" ||

      !Number.isInteger(value) ||

      value < 0 ||

      value > LIMITS.MAX_POINTS_PER_CRITERION

    ) {

      return invalidResponse();
    }

    rubricScores.push(value);
  }

  if (

    !Array.isArray(data.misconceptions) ||

    data.misconceptions.length >
      LIMITS.MAX_MISCONCEPTIONS

  ) {

    return invalidResponse();
  }

  const misconceptions =
    data.misconceptions.map(item =>

      readString(

        item,

        LIMITS.MAX_MISCONCEPTION_LENGTH
      )
    );

  return {

    rubricScores,

    feedback:
      readString(

        data.feedback,

        LIMITS.MAX_FEEDBACK_LENGTH
      ),

    misconceptions
  };
}
