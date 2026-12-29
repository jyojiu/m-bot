
import {

  mentorConversationRepository

} from "@m-bot/database";

import type {

  MentorMemoryStatus

} from "@m-bot/database";

import {

  userRepository

} from "../repositories/index.js";

import {

  MentorRequestError

} from "./mentor.service.js";

export class MentorMemoryService {

  private async requireRegisteredUser(
    discordId: string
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

    return user;
  }

  async getStatus(
    discordId: string
  ): Promise<MentorMemoryStatus> {

    const user =
      await this.requireRegisteredUser(
        discordId
      );

    return mentorConversationRepository.getStatus(

      user.id
    );
  }

  async enable(
    discordId: string
  ): Promise<MentorMemoryStatus> {

    const user =
      await this.requireRegisteredUser(
        discordId
      );

    if (

      !user.isActive ||

      !user.profile?.onboardingCompleted

    ) {

      throw new MentorRequestError(

        "You must have an active account and complete onboarding before enabling conversation memory."
      );
    }

    return mentorConversationRepository.enableMemory(

      user.id
    );
  }

  async clear(
    discordId: string
  ): Promise<MentorMemoryStatus> {

    const user =
      await this.requireRegisteredUser(
        discordId
      );

    return mentorConversationRepository.clearHistory(

      user.id
    );
  }

  async disable(
    discordId: string
  ): Promise<MentorMemoryStatus> {

    const user =
      await this.requireRegisteredUser(
        discordId
      );

    return mentorConversationRepository.disableMemory(

      user.id
    );
  }
}

export const mentorMemoryService =
  new MentorMemoryService();
