export interface MentorConversationHistoryTurn {

  question: string;

  answer: string;
}

export interface MentorMemoryStatus {

  enabled: boolean;

  savedTurns: number;
}

export interface MentorConversationReservation {

  userId: string;

  requestId: string;

  revision: number;

  history: MentorConversationHistoryTurn[];
}

export type BeginMentorTurnResult =

  | {
      status: "DISABLED";
    }

  | {
      status: "BUSY";
    }

  | {
      status: "READY";

      reservation: MentorConversationReservation;
    };

export interface CompleteMentorTurnInput {

  reservation: MentorConversationReservation;

  question: string;

  answer: string;
}