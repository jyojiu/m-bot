
import {

  AIError,

  AIErrorCode

} from "@m-bot/ai";

import type {

  GeneratedAssessmentQuestion

} from "@m-bot/database";

import {

  ASSESSMENT_CONSTANTS

} from "../constants/index.js";


function invalidQuestion(): never {

  throw new AIError(

    AIErrorCode.INVALID_RESPONSE,

    "The AI provider returned an invalid assessment question."
  );
}

function validateString(

  value: unknown,

  maxLength: number

): string {

  if (typeof value !== "string") {

    return invalidQuestion();
  }

  const trimmed = value.trim();

  if (

    trimmed.length === 0 ||

    trimmed.length > maxLength

  ) {

    return invalidQuestion();
  }

  return trimmed;
}


export function parseAssessmentQuestion(
  content: string
): GeneratedAssessmentQuestion {

  const trimmed =
    content.trim();

  // Some providers wrap JSON inside a code block
  // even when instructed not to.

  const fenced =
    trimmed.match(
      /^```(?:json)?\s*([\s\S]*?)\s*```$/i
    );

  const json =
    fenced?.[1] ?? trimmed;

  let parsed: unknown;

  try {

    parsed = JSON.parse(json);

  } catch {

    return invalidQuestion();
  }

  if (

    !parsed ||

    typeof parsed !== "object" ||

    Array.isArray(parsed)

  ) {

    return invalidQuestion();
  }

  const data =
    parsed as Record<string, unknown>;

  const concept =
    validateString(

      data.concept,

      ASSESSMENT_CONSTANTS.MAX_CONCEPT_LENGTH
    );

  const question =
    validateString(

      data.question,

      ASSESSMENT_CONSTANTS.MAX_QUESTION_LENGTH
    );

  const explanation =
    validateString(

      data.explanation,

      ASSESSMENT_CONSTANTS.MAX_EXPLANATION_LENGTH
    );

  if (

    !Array.isArray(data.options) ||

    data.options.length !==
      ASSESSMENT_CONSTANTS.OPTION_COUNT

  ) {

    return invalidQuestion();
  }

  const options =
    data.options.map(option =>

      validateString(

        option,

        ASSESSMENT_CONSTANTS.MAX_OPTION_LENGTH
      )
    );

  const uniqueOptions =
    new Set(

      options.map(option =>
        option.toLowerCase()
      )
    );

  if (

    uniqueOptions.size !==
      ASSESSMENT_CONSTANTS.OPTION_COUNT

  ) {

    return invalidQuestion();
  }

  const correctIndex =
    data.correctIndex;

  if (

    typeof correctIndex !== "number" ||

    !Number.isInteger(correctIndex) ||

    correctIndex < 0 ||

    correctIndex >= options.length

  ) {

    return invalidQuestion();
  }

  return {

    concept,

    question,

    options,

    correctIndex,

    explanation
  };
}
