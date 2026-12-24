import { userRepository } from "../repositories/index.js";
import type { RegisterUserInput } from "../types/index.js";

export class UserService {

  async registerUser(data: RegisterUserInput) {
    const user = await userRepository.registerOrUpdate(data);

    return {
      user,
      onboardingCompleted:
        user.profile?.onboardingCompleted ?? false
    };
  }

  async getUser(discordId: string) {
    return userRepository.findByDiscordId(discordId);
  }
}

export const userService = new UserService();