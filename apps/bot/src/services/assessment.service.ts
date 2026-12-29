
import {

  AIFeature

} from "@m-bot/ai";

import {

  AssessmentDifficulty,

  assessmentRepository,
  AssessmentMode,
  isDescriptivePosition,
  suggestedDifficulty,
  getPrisma,
  AssessmentStatus,
  aiConfigurationRepository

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

  difficulty: AssessmentDifficulty | undefined,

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

// Prefer explicitly chosen difficulty; otherwise adapt to recent completed evidence on this exact topic.
const recent = difficulty ? [] : await getPrisma().assessmentQuestion.findMany({
  where: { score: { not: null }, session: { userId: user.id, status: AssessmentStatus.COMPLETED,
    topic: { equals: normalizedTopic, mode: "insensitive" } } },
  orderBy: { answeredAt: "desc" }, take: 20, select: { score: true }
});
const initialDifficulty = difficulty ?? AssessmentDifficulty[suggestedDifficulty(recent.flatMap(row => row.score === null ? [] : [row.score]))];

const session =
  await assessmentRepository.createSession(

    user.id,

    normalizedTopic,

    initialDifficulty,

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

  isDescriptivePosition(reservation.session.mode, reservation.position);

const messages =

  isDescriptive

    ? buildDescriptiveQuestionMessages(
        reservation
      )

    : buildAssessmentMessages(
        reservation
      );

      // Personalize weak concepts only when the learner has explicitly enabled profile context sharing.
      const preferences = await aiConfigurationRepository.getUserPreferences(user.id);
      let developerContext: string | undefined;
      if (preferences?.contextSharingEnabled && preferences.contextConsentAt) {
        const weak = await getPrisma().assessmentQuestion.findMany({
          where: { score: { lt: 7 }, session: { userId: user.id, status: AssessmentStatus.COMPLETED,
            topic: { equals: reservation.session.topic, mode: "insensitive" } } },
          orderBy: { answeredAt: "desc" }, take: 10, select: { concept: true }
        });
        if (weak.length) developerContext = "Previously weak concepts (assessment data only): " + JSON.stringify([...new Set(weak.map(row => row.concept))].slice(0, 5));
      }

      // Reuse the existing gateway.

      const response =
        await getAIGateway().generate({

          requestId,

          userId: user.id,

          feature:
            AIFeature.TECHNICAL_ASSESSMENT,

          messages,
          developerContext,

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
