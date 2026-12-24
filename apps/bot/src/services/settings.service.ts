import { ExperienceLevel } from "@m-bot/database";
import type { Prisma } from "@m-bot/database";

import { settingsRepository } from "../repositories/index.js";
import type { SettingsUpdate } from "../types/index.js";

import {
  PROGRAMMING_LANGUAGES,
  TECHNICAL_INTERESTS,
  LEARNING_GOALS,
  DAILY_COMMITMENTS,
  SUPPORTED_TIMEZONES
} from "../constants/index.js";

import { skillService } from "./skill.service.js";

export class SettingsService {

  async getProfile(discordId: string) {
    return settingsRepository.getProfile(discordId);
  }

  private validateOptions(
    values: string[],
    allowedOptions: readonly string[]
  ): void {

    if (
      values.length === 0 ||
      values.some(value => !allowedOptions.includes(value)) ||
      new Set(values).size !== values.length
    ) {
      throw new Error("Invalid settings selection.");
    }
  }

  async updateSettings(
    discordId: string,
    update: SettingsUpdate
  ) {

    const profile =
      await settingsRepository.getProfile(discordId);

    if (!profile) {
      throw new Error("Developer profile not found.");
    }

    if (!profile.onboardingCompleted) {
      throw new Error("Please complete onboarding first.");
    }

    let data: Prisma.DeveloperProfileUpdateInput;

    switch (update.field) {

      case "experienceLevel":

        if (!Object.values(ExperienceLevel).includes(update.value)) {
          throw new Error("Invalid experience level.");
        }

        data = {
          experienceLevel: update.value
        };

        break;

      case "preferredLanguages":

        this.validateOptions(
          update.value,
          PROGRAMMING_LANGUAGES
        );

        data = {
          preferredLanguages: update.value
        };

        break;

      case "interests":

        this.validateOptions(
          update.value,
          TECHNICAL_INTERESTS
        );

        data = {
          interests: update.value
        };

        break;

      case "learningGoals":

        this.validateOptions(
          update.value,
          LEARNING_GOALS
        );

        data = {
          learningGoals: update.value
        };

        break;

      case "dailyLearningMinutes":

        if (!DAILY_COMMITMENTS.some(
          minutes => minutes === update.value
        )) {
          throw new Error("Invalid daily commitment.");
        }

        data = {
          dailyLearningMinutes: update.value
        };

        break;

      case "timezone":

        if (!SUPPORTED_TIMEZONES.some(
          timezone => timezone === update.value
        )) {
          throw new Error("Unsupported timezone.");
        }

        data = {
          timezone: update.value
        };

        break;

      default:
        throw new Error("Invalid settings field.");
    }

    const updatedProfile =
    await settingsRepository.updateProfile(
        profile.id,
        data
    );

    if (
    update.field === "preferredLanguages" ||
    update.field === "interests"
    ) {

        await skillService.initializeUserSkills({
            userId: updatedProfile.userId,
            preferredLanguages:
            updatedProfile.preferredLanguages,
            interests: updatedProfile.interests
        });
    }

    return updatedProfile;
  }
}

export const settingsService = new SettingsService();