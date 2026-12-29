import { isDescriptivePosition } from "./assessment-mode.js";

import {

  AssessmentStatus,

  AssessmentDifficulty,

  AssessmentMode

} from "../../generated/prisma/client.js";

import type {

  Prisma

} from "../../generated/prisma/client.js";

import {
  getPrisma
} from "../../client.js";

export const ASSESSMENT_LIMITS = {

  QUESTION_COUNT: 5,

  GENERATION_LEASE_MS: 5 * 60 * 1000

} as const;

// Public fields. Never expose the answer key
// when presenting an unanswered question.

const questionSelect = {

  id: true,

  sessionId: true,

  position: true,

  difficulty: true,

  concept: true,

  question: true,

  options: true

} as const;

const sessionSelect = {

  id: true,

  userId: true,

  topic: true,

  status: true,

  mode: true,

  nextDifficulty: true,

  questionCount: true,

  answeredCount: true,

  correctCount: true,

  pointsEarned: true,

  createdAt: true,

  finishedAt: true

} as const;

export type AssessmentQuestionView =
  Prisma.AssessmentQuestionGetPayload<{

    select: typeof questionSelect
  }>;

export type AssessmentSessionView =
  Prisma.AssessmentSessionGetPayload<{

    select: typeof sessionSelect
  }>;

export interface GeneratedAssessmentQuestion {

  concept: string;

  question: string;

  options: string[];

  correctIndex: number;

  explanation: string;
}

export interface GeneratedDescriptiveQuestion {

  concept: string;

  question: string;

  options: string[];

  correctIndex: null;

  explanation: string;

  rubric: string[];
}

export interface DescriptiveEvaluationReservation {

  userId: string;

  sessionId: string;

  questionId: string;

  requestId: string;

  position: number;

  difficulty: AssessmentDifficulty;

  question: string;

  concept: string;

  referenceAnswer: string;

  rubric: string[];
}

export interface DescriptiveEvaluation {

  rubricScores: number[];

  feedback: string;

  misconceptions: string[];
}

export type ClaimDescriptiveEvaluationResult =

  | {
      status: "NOT_FOUND";
    }

  | {
      status: "BUSY";
    }

  | {
      status: "RESERVED";

      reservation: DescriptiveEvaluationReservation;
    };

export interface AssessmentGenerationReservation {

  session: AssessmentSessionView;

  requestId: string;

  position: number;

  previousQuestions: string[];
}

export type ClaimAssessmentQuestionResult =

  | {
      status: "NOT_FOUND";
    }

  | {
      status: "BUSY";
    }

  | {
      status: "EXISTING";

      session: AssessmentSessionView;

      question: AssessmentQuestionView;
    }

  | {
      status: "RESERVED";

      reservation: AssessmentGenerationReservation;
    };


function resolveNextDifficulty(

  current: AssessmentDifficulty,

  isCorrect: boolean

): AssessmentDifficulty {

  if (isCorrect) {

    switch (current) {

      case AssessmentDifficulty.EASY:

        return AssessmentDifficulty.MEDIUM;

      case AssessmentDifficulty.MEDIUM:

      case AssessmentDifficulty.HARD:

        return AssessmentDifficulty.HARD;
    }
  }

  switch (current) {

    case AssessmentDifficulty.HARD:

      return AssessmentDifficulty.MEDIUM;

    case AssessmentDifficulty.MEDIUM:

    case AssessmentDifficulty.EASY:

      return AssessmentDifficulty.EASY;
  }
}


export class AssessmentRepository {

  /**
   * Start an assessment session.
   */
async createSession(

  userId: string,

  topic: string,

  difficulty: AssessmentDifficulty,

  mode: AssessmentMode = AssessmentMode.MCQ

): Promise<AssessmentSessionView | null> {

  try {

    return await getPrisma()
      .assessmentSession.create({

        data: {

          userId,

          activeUserId: userId,

          topic,

          mode,

          nextDifficulty: difficulty,

          questionCount:
            ASSESSMENT_LIMITS.QUESTION_COUNT
        },

        select: sessionSelect
      });

  } catch (error) {

    if (

      typeof error === "object" &&

      error !== null &&

      "code" in error &&

      error.code === "P2002"

    ) {

      return null;
    }

    throw error;
  }
}

  /**
   * Get the current active assessment.
   */
  async getActiveSession(
    userId: string
  ): Promise<AssessmentSessionView | null> {

    return getPrisma()
      .assessmentSession.findFirst({

        where: {

          userId,

          activeUserId: userId,

          status: AssessmentStatus.ACTIVE
        },

        select: sessionSelect
      });
  }

  /**
   * Return the active session or most recent assessment.
   */
  async getLatestSession(
    userId: string
  ): Promise<AssessmentSessionView | null> {

    const active =
      await this.getActiveSession(userId);

    if (active) {

      return active;
    }

    return getPrisma()
      .assessmentSession.findFirst({

        where: {
          userId
        },

        orderBy: {
          createdAt: "desc"
        },

        select: sessionSelect
      });
  }

  /**
   * Reserve generation of the next question.
   */
  async claimNextQuestion(

    userId: string,

    requestId: string

  ): Promise<ClaimAssessmentQuestionResult> {

    return getPrisma().$transaction(

      async (tx): Promise<
        ClaimAssessmentQuestionResult
      > => {

        const session =
          await tx.assessmentSession.findFirst({

            where: {

              userId,

              activeUserId: userId,

              status: AssessmentStatus.ACTIVE
            },

            select: sessionSelect
          });

        if (!session) {

          return {
            status: "NOT_FOUND"
          };
        }

        const position =
          session.answeredCount + 1;

        const existing =
          await tx.assessmentQuestion.findUnique({

            where: {

              sessionId_position: {

                sessionId: session.id,

                position
              }
            },

            select: questionSelect
          });

        // Resume an existing unanswered question
        // without consuming another AI request.

        if (existing) {

          return {

            status: "EXISTING",

            session,

            question: existing
          };
        }

        const now = new Date();

        const reserved =
          await tx.assessmentSession.updateMany({

            where: {

              id: session.id,

              userId,

              status:
                AssessmentStatus.ACTIVE,

              answeredCount:
                session.answeredCount,

              questions: {

                none: {
                  position
                }
              },

              OR: [

                {
                  generationRequestId: null
                },

                {
                  generationExpiresAt: {
                    lte: now
                  }
                }
              ]
            },

            data: {

              generationRequestId:
                requestId,

              generationExpiresAt:
                new Date(

                  now.getTime() +

                  ASSESSMENT_LIMITS.GENERATION_LEASE_MS
                )
            }
          });

        if (reserved.count !== 1) {

          return {
            status: "BUSY"
          };
        }

        const previous =
          await tx.assessmentQuestion.findMany({

            where: {
              sessionId: session.id
            },

            orderBy: {
              position: "asc"
            },

            select: {
              question: true
            }
          });

        return {

          status: "RESERVED",

          reservation: {

            session,

            position,

            requestId,

            previousQuestions:
              previous.map(item => item.question)
          }
        };
      }
    );
  }

  /**
   * Persist a successfully generated question.
   */
async saveQuestion(

  reservation: AssessmentGenerationReservation,

  generated:
    | GeneratedAssessmentQuestion
    | GeneratedDescriptiveQuestion

): Promise<AssessmentQuestionView | null> {

    const { session } = reservation;

    if (

  isDescriptivePosition(session.mode, reservation.position) &&

  (
    generated.correctIndex !== null ||

    !("rubric" in generated) ||

    generated.rubric.length !== 5
  )

) {

  throw new Error(
    "Invalid descriptive question payload."
  );
}

if (

  !isDescriptivePosition(session.mode, reservation.position) &&

  generated.correctIndex === null

) {

  throw new Error(
    "Invalid MCQ question payload."
  );
}

    return getPrisma().$transaction(async tx => {

      const updated =
        await tx.assessmentSession.updateMany({

          where: {

            id: session.id,

            userId: session.userId,

            status: AssessmentStatus.ACTIVE,

            answeredCount:
              reservation.position - 1,

            generationRequestId:
              reservation.requestId,

            generationExpiresAt: {
              gt: new Date()
            }
          },

          data: {

            generationRequestId: null,

            generationExpiresAt: null
          }
        });

      if (updated.count !== 1) {

        return null;
      }

      return tx.assessmentQuestion.create({

        data: {

          sessionId: session.id,

          position: reservation.position,

          difficulty: session.nextDifficulty,

          generationRequestId:
            reservation.requestId,

          ...generated
        },

        select: questionSelect
      });
    });
  }

  /**
   * Release a failed or abandoned generation request.
   */
  async releaseGeneration(
    reservation: AssessmentGenerationReservation
  ): Promise<void> {

    await getPrisma().assessmentSession.updateMany({

      where: {

        id: reservation.session.id,

        userId: reservation.session.userId,

        generationRequestId:
          reservation.requestId
      },

      data: {

        generationRequestId: null,

        generationExpiresAt: null
      }
    });
  }

  /**
   * Grade and persist a selected answer atomically.
   */
  async submitAnswer(

    userId: string,

    questionId: string,

    selectedIndex: number

  ) {

    if (

      !Number.isInteger(selectedIndex) ||

      selectedIndex < 0 ||

      selectedIndex > 3

    ) {

      return null;
    }

    return getPrisma().$transaction(async tx => {

      const question =
        await tx.assessmentQuestion.findFirst({

          where: {

            id: questionId,

            answeredAt: null,

            session: {

              userId,

              status: AssessmentStatus.ACTIVE
            }
          },

          include: {

            session: true
          }
        });
if (

  !question ||

  isDescriptivePosition(question.session.mode, question.position) ||

  question.correctIndex === null

) {

  return null;
}

const correctIndex =
  question.correctIndex;
      

const isCorrect =
  selectedIndex === correctIndex;

const score =
  isCorrect ? 10 : 0;

      const answeredCount =
        question.session.answeredCount + 1;

      const completed =
        answeredCount >= question.session.questionCount;

      const now = new Date();

      const nextDifficulty =
        resolveNextDifficulty(

          question.difficulty,

          isCorrect
        );

      // Acquire the session update atomically.
      // Stale or duplicate button clicks cannot increment
      // the score more than once.

      const updated =
        await tx.assessmentSession.updateMany({

          where: {

            id: question.sessionId,

            userId,

            status: AssessmentStatus.ACTIVE,

            answeredCount:
              question.position - 1
          },

          data: {

            answeredCount: {
              increment: 1
            },
            pointsEarned: {
  increment: score
},

            correctCount: {
              increment: isCorrect ? 1 : 0
            },

            nextDifficulty,

            ...(completed

              ? {

                  status:
                    AssessmentStatus.COMPLETED,

                  activeUserId: null,

                  finishedAt: now
                }

              : {})
          }
        });

      if (updated.count !== 1) {

        return null;
      }

      const saved =
        await tx.assessmentQuestion.updateMany({

          where: {

            id: question.id,

            answeredAt: null
          },

          data: {

            selectedIndex,

            isCorrect,
            score,
            answeredAt: now
          }
        });

      if (saved.count !== 1) {

        // Roll back the session score update.

        throw new Error(
          "Unable to persist assessment answer."
        );
      }

      const session =
        await tx.assessmentSession.findUniqueOrThrow({

          where: {
            id: question.sessionId
          },

          select: sessionSelect
        });

      return {

        isCorrect,

        selectedIndex,

correctIndex,

        options:
          question.options,

        explanation:
          question.explanation,

        concept:
          question.concept,

        difficulty:
          question.difficulty,

        session
      };
    });
  }

  /**
   * Cancel an active assessment without deleting results.
   */
  async cancelSession(
    userId: string
  ): Promise<boolean> {

    const result =
      await getPrisma().assessmentSession.updateMany({

        where: {

          userId,

          activeUserId: userId,

          status: AssessmentStatus.ACTIVE
        },

        data: {

          status: AssessmentStatus.CANCELLED,

          activeUserId: null,

          generationRequestId: null,

          generationExpiresAt: null,

          finishedAt: new Date()
        }
      });

    return result.count === 1;
  }

async claimDescriptiveEvaluation(

  userId: string,

  questionId: string,

  requestId: string

): Promise<ClaimDescriptiveEvaluationResult> {

  return getPrisma().$transaction(

    async (tx): Promise<
      ClaimDescriptiveEvaluationResult
    > => {

      const question =
        await tx.assessmentQuestion.findFirst({

          where: {

            id: questionId,

            answeredAt: null,

            correctIndex: null,

            session: {

              userId,

              status:
                AssessmentStatus.ACTIVE,

              mode: { in: [AssessmentMode.DESCRIPTIVE, AssessmentMode.MIXED] }
            }
          },

          include: {

            session: true
          }
        });

      if (

        !question ||

        question.rubric.length !== 5

      ) {

        return {
          status: "NOT_FOUND"
        };
      }

      const now = new Date();

      const claimed =
        await tx.assessmentSession.updateMany({

          where: {

            id: question.sessionId,

            userId,

            status:
              AssessmentStatus.ACTIVE,

            mode: { in: [AssessmentMode.DESCRIPTIVE, AssessmentMode.MIXED] },

            answeredCount:
              question.position - 1,

            OR: [

              {
                generationRequestId: null
              },

              {
                generationExpiresAt: {
                  lte: now
                }
              }
            ]
          },

          data: {

            generationRequestId:
              requestId,

            generationExpiresAt:
              new Date(

                now.getTime() +

                ASSESSMENT_LIMITS.GENERATION_LEASE_MS
              )
          }
        });

      if (claimed.count !== 1) {

        return {
          status: "BUSY"
        };
      }

      return {

        status: "RESERVED",

        reservation: {

          userId,

          sessionId:
            question.sessionId,

          questionId:
            question.id,

          requestId,

          position:
            question.position,

          difficulty:
            question.difficulty,

          question:
            question.question,

          concept:
            question.concept,

          referenceAnswer:
            question.explanation,

          rubric:
            question.rubric
        }
      };
    }
  );
}

async completeDescriptiveEvaluation(

  reservation: DescriptiveEvaluationReservation,

  writtenAnswer: string,

  evaluation: DescriptiveEvaluation

) {

  if (

    evaluation.rubricScores.length !== 5 ||

    !evaluation.rubricScores.every(
      score =>
        Number.isInteger(score) &&
        score >= 0 &&
        score <= 2
    )

  ) {

    throw new Error(
      "Invalid descriptive evaluation scores."
    );
  }

  // Calculate the total locally.

  const score =
    evaluation.rubricScores.reduce(

      (total, current) =>
        total + current,

      0
    );

  const nextDifficulty =

    score >= 8

      ? resolveNextDifficulty(
          reservation.difficulty,
          true
        )

      : score <= 4

        ? resolveNextDifficulty(
            reservation.difficulty,
            false
          )

        : reservation.difficulty;

  return getPrisma().$transaction(async tx => {

    const session =
      await tx.assessmentSession.findFirst({

        where: {

          id: reservation.sessionId,

          userId: reservation.userId,

          status:
            AssessmentStatus.ACTIVE,

          mode: { in: [AssessmentMode.DESCRIPTIVE, AssessmentMode.MIXED] }
        },

        select: sessionSelect
      });

    if (!session) {

      return null;
    }

    const completed =

      session.answeredCount + 1 >=
      session.questionCount;

    const now = new Date();

    const updated =
      await tx.assessmentSession.updateMany({

        where: {

          id: reservation.sessionId,

          userId: reservation.userId,

          status:
            AssessmentStatus.ACTIVE,

          answeredCount:
            reservation.position - 1,

          generationRequestId:
            reservation.requestId,

          generationExpiresAt: {
            gt: now
          }
        },

        data: {

          answeredCount: {
            increment: 1
          },

          pointsEarned: {
            increment: score
          },

          nextDifficulty,

          generationRequestId: null,

          generationExpiresAt: null,

          ...(completed

            ? {

                status:
                  AssessmentStatus.COMPLETED,

                activeUserId: null,

                finishedAt: now
              }

            : {})
        }
      });

    if (updated.count !== 1) {

      return null;
    }

    const saved =
      await tx.assessmentQuestion.updateMany({

        where: {

          id: reservation.questionId,

          sessionId: session.id,

          answeredAt: null
        },

        data: {

          writtenAnswer,

          score,

          rubricScores:
            evaluation.rubricScores,

          evaluationFeedback:
            evaluation.feedback,

          misconceptions:
            evaluation.misconceptions,

          answeredAt: now
        }
      });

    if (saved.count !== 1) {

      // Roll back the score and session updates.

      throw new Error(
        "Unable to persist descriptive evaluation."
      );
    }

    const updatedSession =
      await tx.assessmentSession.findUniqueOrThrow({

        where: {
          id: session.id
        },

        select: sessionSelect
      });

    return {

      score,

      rubric:
        reservation.rubric,

      rubricScores:
        evaluation.rubricScores,

      feedback:
        evaluation.feedback,

      misconceptions:
        evaluation.misconceptions,

      referenceAnswer:
        reservation.referenceAnswer,

      session:
        updatedSession
    };
  });
}
async releaseEvaluation(

  reservation:
    DescriptiveEvaluationReservation

): Promise<void> {

  await getPrisma()
    .assessmentSession.updateMany({

      where: {

        id: reservation.sessionId,

        userId: reservation.userId,

        generationRequestId:
          reservation.requestId
      },

      data: {

        generationRequestId: null,

        generationExpiresAt: null
      }
    });
}
}

export const assessmentRepository =
  new AssessmentRepository();
