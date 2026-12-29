
import {

  AIRole

} from "@m-bot/ai";

import type {

  AIMessage

} from "@m-bot/ai";

import type {

  MentorConversationHistoryTurn

} from "@m-bot/database";

import {

  MEMORY_CONSTANTS

} from "../constants/index.js";

import {

  buildMentorMessages

} from "./mentor.prompt.js";

/**
 * Select the newest complete conversation turns
 * that fit within the history budget.
 */
export function selectConversationHistory(

  history: MentorConversationHistoryTurn[]

): MentorConversationHistoryTurn[] {

  const selected:
    MentorConversationHistoryTurn[] = [];

  let totalCharacters = 0;

  const recentHistory =
    history.slice(
      -MEMORY_CONSTANTS.MAX_HISTORY_TURNS
    );

  for (const turn of recentHistory.reverse()) {

    const question =
      turn.question.trim();

    const answer =
      turn.answer.trim();

    if (!question || !answer) {

      continue;
    }

    const turnLength =

      question.length +

      answer.length;

    if (

      totalCharacters + turnLength >

      MEMORY_CONSTANTS.MAX_HISTORY_CHARACTERS

    ) {

      break;
    }

    selected.unshift({

      question,

      answer
    });

    totalCharacters += turnLength;
  }

  return selected;
}

/**
 * Build a valid multi-turn conversation.
 */
export function buildConversationMessages(

  question: string,

  history: MentorConversationHistoryTurn[]

): AIMessage[] {

  const baseMessages =
    buildMentorMessages(question);

  const selectedHistory =
    selectConversationHistory(history);

  const historicalMessages:
    AIMessage[] = [];

  for (const turn of selectedHistory) {

    historicalMessages.push(

      {
        role: AIRole.USER,

        content: turn.question
      },

      {
        role: AIRole.ASSISTANT,

        content: turn.answer
      }
    );
  }

  return [

    // Keep the original system prompt first.

    ...baseMessages.slice(0, -1),

    // Include completed conversation turns.

    ...historicalMessages,

    // Keep the current user question last.

    ...baseMessages.slice(-1)
  ];
}
