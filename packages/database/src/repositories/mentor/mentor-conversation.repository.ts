
import {
  getPrisma
} from "../../client.js";

import type {

  MentorMemoryStatus,

  BeginMentorTurnResult,

  CompleteMentorTurnInput,

  MentorConversationReservation

} from "./mentor-conversation.types.js";

export const MENTOR_MEMORY_LIMITS = {

  MAX_SAVED_TURNS: 10,

  MAX_QUESTION_CHARACTERS: 4000,

  MAX_ANSWER_CHARACTERS: 16000,

  RESERVATION_DURATION_MS: 5 * 60 * 1000

} as const;

export class MentorConversationRepository {

  /**
   * Return the user's current memory preference.
   */
  async getStatus(
    userId: string
  ): Promise<MentorMemoryStatus> {

    const conversation =
      await getPrisma()
        .mentorConversation.findUnique({

          where: {
            userId
          },

          select: {

            enabled: true,

            _count: {

              select: {
                turns: true
              }
            }
          }
        });

    return {

      enabled:
        conversation?.enabled ?? false,

      savedTurns:
        conversation?._count.turns ?? 0
    };
  }

  /**
   * Enable persistent conversation memory.
   */
  async enableMemory(
    userId: string
  ): Promise<MentorMemoryStatus> {

    await getPrisma()
      .mentorConversation.upsert({

        where: {
          userId
        },

        create: {

          userId,

          enabled: true
        },

        update: {

          enabled: true
        }
      });

    return this.getStatus(userId);
  }

  /**
   * Clear history while preserving the memory preference.
   */
  async clearHistory(
    userId: string
  ): Promise<MentorMemoryStatus> {

    await this.resetConversation(
      userId,
      false
    );

    return this.getStatus(userId);
  }

  /**
   * Disable memory and delete all stored turns.
   */
  async disableMemory(
    userId: string
  ): Promise<MentorMemoryStatus> {

    await this.resetConversation(
      userId,
      true
    );

    return this.getStatus(userId);
  }

  /**
   * Invalidate outstanding reservations and clear history.
   *
   * The transaction ensures that an older request cannot
   * save its response after the reset has completed.
   */
  private async resetConversation(

    userId: string,

    disable: boolean

  ): Promise<void> {

    const prisma = getPrisma();

    await prisma.$transaction(async tx => {

      await tx.mentorConversation.upsert({

        where: {
          userId
        },

        create: {

          userId,

          enabled: false
        },

        update: {

          ...(disable
            ? { enabled: false }
            : {}),

          revision: {
            increment: 1
          },

          pendingRequestId: null,

          pendingUntil: null
        }
      });

      await tx.mentorConversationTurn.deleteMany({

        where: {
          userId
        }
      });
    });
  }

  /**
   * Reserve a conversation turn and retrieve recent history.
   */
  async beginTurn(

    userId: string,

    requestId: string

  ): Promise<BeginMentorTurnResult> {

    const prisma = getPrisma();

    return prisma.$transaction(
      async (tx): Promise<BeginMentorTurnResult> => {

        const conversation =
          await tx.mentorConversation.findUnique({

            where: {
              userId
            },

            select: {

              enabled: true,

              revision: true
            }
          });

        // Memory is opt-in.

        if (!conversation?.enabled) {

          return {
            status: "DISABLED"
          };
        }

        const now = new Date();

        const expiresAt = new Date(

          now.getTime() +

          MENTOR_MEMORY_LIMITS
            .RESERVATION_DURATION_MS
        );

        // Only one request can reserve the conversation.

        const claimed =
          await tx.mentorConversation.updateMany({

            where: {

              userId,

              enabled: true,

              revision:
                conversation.revision,

              OR: [

                {
                  pendingRequestId: null
                },

                {
                  pendingUntil: {
                    lte: now
                  }
                }
              ]
            },

            data: {

              pendingRequestId:
                requestId,

              pendingUntil:
                expiresAt
            }
          });

        if (claimed.count !== 1) {

          return {
            status: "BUSY"
          };
        }

        // Retrieve most recent completed turns.

        const history =
          await tx.mentorConversationTurn.findMany({

            where: {
              userId
            },

            orderBy: {
              id: "desc"
            },

            take:
              MENTOR_MEMORY_LIMITS.MAX_SAVED_TURNS,

            select: {

              question: true,

              answer: true
            }
          });

        return {

          status: "READY",

          reservation: {

            userId,

            requestId,

            revision:
              conversation.revision,

            // Restore chronological ordering.

            history:
              history.reverse()
          }
        };
      }
    );
  }

  /**
   * Store a successfully completed question-answer pair.
   */
  async completeTurn(
    input: CompleteMentorTurnInput
  ): Promise<boolean> {

    const prisma = getPrisma();

    const {
      reservation
    } = input;

    const now = new Date();

    return prisma.$transaction(async tx => {

      // Verify that the reservation still belongs to
      // this request and has not been invalidated.

      const completed =
        await tx.mentorConversation.updateMany({

          where: {

            userId: reservation.userId,

            enabled: true,

            revision: reservation.revision,

            pendingRequestId:
              reservation.requestId,

            pendingUntil: {
              gt: now
            }
          },

          data: {

            pendingRequestId: null,

            pendingUntil: null
          }
        });

      if (completed.count !== 1) {

        return false;
      }

      const question =
        input.question.slice(

          0,

          MENTOR_MEMORY_LIMITS
            .MAX_QUESTION_CHARACTERS
        );

      const truncationNotice =
        "\n[Answer shortened for conversation memory.]";

      const answer =

        input.answer.length >
          MENTOR_MEMORY_LIMITS.MAX_ANSWER_CHARACTERS

          ? input.answer.slice(

              0,

              MENTOR_MEMORY_LIMITS.MAX_ANSWER_CHARACTERS -
                truncationNotice.length

            ) + truncationNotice

          : input.answer;

      // Store both messages as one completed turn.

      await tx.mentorConversationTurn.create({

        data: {

          userId:
            reservation.userId,

          requestId:
            reservation.requestId,

          question,

          answer
        }
      });

      // Retain only the most recent turns.

      const retainedTurns =
        await tx.mentorConversationTurn.findMany({

          where: {
            userId: reservation.userId
          },

          orderBy: {
            id: "desc"
          },

          take:
            MENTOR_MEMORY_LIMITS.MAX_SAVED_TURNS,

          select: {
            id: true
          }
        });

      await tx.mentorConversationTurn.deleteMany({

        where: {

          userId:
            reservation.userId,

          id: {

            notIn:
              retainedTurns.map(turn => turn.id)
          }
        }
      });

      return true;
    });
  }

  /**
   * Release a reservation without recording a turn.
   *
   * Used when an AI request fails or is cancelled.
   */
  async releaseTurn(
    reservation: MentorConversationReservation
  ): Promise<void> {

    await getPrisma()
      .mentorConversation.updateMany({

        where: {

          userId:
            reservation.userId,

          revision:
            reservation.revision,

          pendingRequestId:
            reservation.requestId
        },

        data: {

          pendingRequestId: null,

          pendingUntil: null
        }
      });
  }
}

export const mentorConversationRepository =
  new MentorConversationRepository();
