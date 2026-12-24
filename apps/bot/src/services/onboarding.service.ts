import {
  ExperienceLevel,
  OnboardingStep
} from "@m-bot/database";

import type { Prisma } from "@m-bot/database";

import { onboardingRepository } from "../repositories/index.js";

import type {OnboardingUpdate} from "../types/index.js";

import { skillService } from "./skill.service.js";

import {
  PROGRAMMING_LANGUAGES,
  TECHNICAL_INTERESTS,
  LEARNING_GOALS,
  DAILY_COMMITMENTS
} from "../constants/index.js";

export class OnboardingService {

  async getProfile(discordId: string) {
    return onboardingRepository.getProfile(discordId);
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
      throw new Error("Invalid onboarding selection.");
    }
  }

  async submitStep(
    discordId: string,
    update: OnboardingUpdate
  ) {
    const profile =
      await onboardingRepository.getProfile(discordId);

    if (!profile) {
      throw new Error("Developer profile not found.");
    }

    if (profile.onboardingCompleted) {
      return profile;
    }

    if (profile.onboardingStep !== update.step) {
      throw new Error(
        "This onboarding step has expired. Please use /start."
      );
    }

    let data: Prisma.DeveloperProfileUpdateManyMutationInput;

    switch (update.step) {

      case OnboardingStep.EXPERIENCE_LEVEL:

        if (!Object.values(ExperienceLevel).includes(update.value)) {
          throw new Error("Invalid experience level.");
        }

        data = {
          experienceLevel: update.value,
          onboardingStep: OnboardingStep.PROGRAMMING_LANGUAGES
        };

        break;

      case OnboardingStep.PROGRAMMING_LANGUAGES:

        this.validateOptions(
          update.value,
          PROGRAMMING_LANGUAGES
        );

        data = {
          preferredLanguages: update.value,
          onboardingStep: OnboardingStep.TECHNICAL_INTERESTS
        };

        break;

      case OnboardingStep.TECHNICAL_INTERESTS:

        this.validateOptions(
          update.value,
          TECHNICAL_INTERESTS
        );

        data = {
          interests: update.value,
          onboardingStep: OnboardingStep.LEARNING_GOALS
        };

        break;

      case OnboardingStep.LEARNING_GOALS:

        this.validateOptions(
          update.value,
          LEARNING_GOALS
        );

        data = {
          learningGoals: update.value,
          onboardingStep: OnboardingStep.DAILY_COMMITMENT
        };

        break;

      case OnboardingStep.DAILY_COMMITMENT:

        if (!DAILY_COMMITMENTS.some(
          minutes => minutes === update.value
        )) {
          throw new Error("Invalid daily commitment.");
        }

        data = {
          dailyLearningMinutes: update.value,
          onboardingStep: OnboardingStep.COMPLETED,
          onboardingCompleted: true
        };

        break;

      default:
        throw new Error("Invalid onboarding step.");
    }

    const result = await onboardingRepository.updateProfile(
      profile.id,
      update.step,
      data
    );

    if (result.count !== 1) {
      throw new Error(
        "Onboarding progress has changed. Please use /start."
      );
    }

    const updatedProfile =
      await onboardingRepository.getProfile(discordId);

    if (!updatedProfile) {
      throw new Error("Developer profile not found.");
    }

    if (updatedProfile.onboardingCompleted) {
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

export const onboardingService = new OnboardingService();