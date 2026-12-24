import { getPrisma } from "@m-bot/database";
import type { RegisterUserInput } from "../types/index.js";

export class UserRepository {

  async findByDiscordId(discordId: string) {
    return getPrisma().user.findUnique({
      where: {
        discordId
      },
      include: {
        profile: true
      }
    });
  }

  async registerOrUpdate(data: RegisterUserInput) {
    return getPrisma().user.upsert({
      where: {
        discordId: data.discordId
      },
      update: {
        username: data.username,
        displayName: data.displayName,
        avatarUrl: data.avatarUrl
      },
      create: {
        discordId: data.discordId,
        username: data.username,
        displayName: data.displayName,
        avatarUrl: data.avatarUrl,
        profile: {
          create: {}
        }
      },
      include: {
        profile: true
      }
    });
  }
}

export const userRepository = new UserRepository();