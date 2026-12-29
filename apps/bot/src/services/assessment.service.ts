
import {

  AIFeature

} from "@m-bot/ai";

import {

  AssessmentDifficulty,

  assessmentRepository,
  AssessmentMode

} from "@m-bot/database";

import {

  userRepository

} from "../repositories/index.js";

import {

  getAIGateway

} from "../infrastructure/ai/index.js";

import {

  buildAssessmentMessages,

  buildDescriptiveQuestionMessages,

  buildDescriptiveEvaluationMessages

} from "../prompts/index.js";

import {

  parseDescriptiveQuestion,

  parseDescriptiveEvaluation

} from "../utils/descriptive-assessment.utils.js";

import {

  parseAssessmentQuestion

} from "../utils/assessment-validator.utils.js";

import {

  ASSESSMENT_CONSTANTS,

  DESCRIPTIVE_ASSESSMENT_CONSTANTS

} from "../constants/index.js";

import {

  MentorRequestError

} from "./mentor.service.js";


export class AssessmentService {

  private async requireUser(

    discordId: string,

    requireActive = true

  ) {

    const user =
      await userRepository.findByDiscordId(
        discordId
      );

    if (!user) {

      throw new MentorRequestError(

        "Register using `/start` first."
      );
    }

    if (

      requireActive &&

      (

        !user.isActive ||

        !user.profile?.onboardingCompleted
      )

    ) {

      throw new MentorRequestError(

        "Complete onboarding before starting a technical assessment."
      );
    }

    return user;
  }

  /**
   * Start and persist a new assessment.
   */
async start(

  discordId: string,

  topic: string,

  difficulty: AssessmentDifficulty,

  mode: AssessmentMode = AssessmentMode.MCQ

) {

    const user =
      await this.requireUser(discordId);

    const normalizedTopic =
      topic.trim();

    if (

      normalizedTopic.length === 0 ||

      normalizedTopic.length >
        ASSESSMENT_CONSTANTS.MAX_TOPIC_LENGTH

    ) {

      throw new MentorRequestError(

        "Enter a valid software engineering topic."
      );
    }

const session =
  await assessmentRepository.createSession(

    user.id,

    normalizedTopic,

    difficulty,

    mode
  );

    if (!session) {

      throw new MentorRequestError(

        "You already have an active assessment. Use `/assessment next` to continue or `/assessment cancel` to stop it."
      );
    }

    return session;
  }

  /**
   * Generate or resume the next question.
   */
  async next(

    discordId: string,

    requestId: string

  ) {

    const user =
      await this.requireUser(discordId);

    const result =
      await assessmentRepository.claimNextQuestion(

        user.id,

        requestId
      );

    switch (result.status) {

      case "NOT_FOUND":

        throw new MentorRequestError(

          "No active assessment found. Use `/assessment start`."
        );

      case "BUSY":

        throw new MentorRequestError(

          "A question is being generated or the assessment was recently updated. Try `/assessment next` again."
        );

      case "EXISTING":

        return {

          session: result.session,

          question: result.question
        };

      case "RESERVED":

        break;
    }

    const reservation =
      result.reservation;

    try {

const isDescriptive =

  reservation.session.mode ===
    AssessmentMode.DESCRIPTIVE;

const messages =

  isDescriptive

    ? buildDescriptiveQuestionMessages(
        reservation
      )

    : buildAssessmentMessages(
        reservation
      );

      // Reuse the existing gateway.

      const response =
        await getAIGateway().generate({

          requestId,

          userId: user.id,

          feature:
            AIFeature.TECHNICAL_ASSESSMENT,

          messages,

          options: {

            responseFormat: "text"
          }
        });

const generated =

  isDescriptive

    ? parseDescriptiveQuestion(
        response.content
      )

    : parseAssessmentQuestion(
        response.content
      );

      const question =
        await assessmentRepository.saveQuestion(

          reservation,

          generated
        );

      if (!question) {

        throw new MentorRequestError(

          "The assessment changed while the question was being generated. Run `/assessment next` again."
        );
      }

      return {

        session:
          reservation.session,

        question
      };

    } finally {

      try {

        await assessmentRepository.releaseGeneration(

          reservation
        );

      } catch {

        console.warn(

          "[Assessment] Generation reservation release failed.",

          {
            requestId
          }
        );
      }
    }
  }

  /**
   * Score a selected answer.
   */
  async answer(

    discordId: string,

    questionId: string,

    selectedIndex: number

  ) {

    const user =
      await this.requireUser(discordId);

    const result =
      await assessmentRepository.submitAnswer(

        user.id,

        questionId,

        selectedIndex
      );

    if (!result) {

      throw new MentorRequestError(

        "This question has already been answered or the assessment is no longer active."
      );
    }

    return result;
  }

  /**
   * Get assessment progress.
   */
  async getStatus(
    discordId: string
  ) {

    const user =
      await this.requireUser(
        discordId,
        false
      );

    return assessmentRepository.getLatestSession(

      user.id
    );
  }

  /**
   * Cancel the active assessment.
   */
  async cancel(
    discordId: string
  ): Promise<boolean> {

    const user =
      await this.requireUser(
        discordId,
        false
      );

    return assessmentRepository.cancelSession(

      user.id
    );
  }

async evaluateWrittenAnswer(

  discordId: string,

  questionId: string,

  answer: string,

  requestId: string

) {

  // Validate the submitted answer.

  const writtenAnswer =
    answer.trim();

  if (

    writtenAnswer.length <
      DESCRIPTIVE_ASSESSMENT_CONSTANTS.MIN_ANSWER_LENGTH ||

    writtenAnswer.length >
      DESCRIPTIVE_ASSESSMENT_CONSTANTS.MAX_ANSWER_LENGTH

  ) {

    throw new MentorRequestError(

      "Enter a non-empty answer of no more than 3000 characters."
    );
  }

  // Verify the registered user.

  const user =
    await this.requireUser(
      discordId
    );

  // Reserve the evaluation.

  const result =
    await assessmentRepository
      .claimDescriptiveEvaluation(

        user.id,

        questionId,

        requestId
      );

  if (result.status === "NOT_FOUND") {

    throw new MentorRequestError(

      "This question is unavailable, already answered, or the assessment has ended."
    );
  }

  if (result.status === "BUSY") {

    throw new MentorRequestError(

      "An assessment request is already being processed. Please try again shortly."
    );
  }

  const reservation =
    result.reservation;

  try {

    const messages =
      buildDescriptiveEvaluationMessages(

        reservation,

        writtenAnswer
      );

    // Submit the evaluation through the central gateway.

    const response =
      await getAIGateway().generate({

        requestId,

        userId: user.id,

        feature:
          AIFeature.TECHNICAL_ASSESSMENT,

        messages,

        options: {

          responseFormat: "text"
        }
      });

    // Validate the model's evaluation.

    const evaluation =
      parseDescriptiveEvaluation(

        response.content
      );

    // Persist the answer and calculate the score.

    const completed =
      await assessmentRepository
        .completeDescriptiveEvaluation(

          reservation,

          writtenAnswer,

          evaluation
        );

    if (!completed) {

      throw new MentorRequestError(

        "The assessment changed during evaluation. Check `/assessment status`."
      );
    }

    return completed;

  } finally {

    try {

      await assessmentRepository.releaseEvaluation(

        reservation
      );

    } catch {

      console.warn(

        "[Assessment] Evaluation reservation release failed.",

        {
          requestId
        }
      );
    }
  }
}

}

export const assessmentService =
  new AssessmentService();
