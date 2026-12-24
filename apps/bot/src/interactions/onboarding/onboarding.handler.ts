import {
  MessageFlags
} from "discord.js";

import type {
  StringSelectMenuInteraction
} from "discord.js";

import {
  ExperienceLevel,
  OnboardingStep
} from "@m-bot/database";

import { onboardingService } from "../../services/index.js";

import type {
  OnboardingUpdate
} from "../../types/index.js";

import {
  ONBOARDING_CUSTOM_ID_PREFIX
} from "../../constants/index.js";

import {
  buildOnboardingMessage
} from "./onboarding.components.js";

function parseOnboardingUpdate(
  step: string | undefined,
  values: string[]
): OnboardingUpdate {

  switch (step) {

    case OnboardingStep.EXPERIENCE_LEVEL: {
      const level = Object.values(ExperienceLevel)
        .find(item => item === values[0]);

      if (!level || values.length !== 1) {
        throw new Error("Invalid experience level.");
      }

      return {
        step,
        value: level
      };
    }

    case OnboardingStep.PROGRAMMING_LANGUAGES:
    case OnboardingStep.TECHNICAL_INTERESTS:
    case OnboardingStep.LEARNING_GOALS:

      return {
        step,
        value: values
      };

    case OnboardingStep.DAILY_COMMITMENT:

      if (values.length !== 1) {
        throw new Error("Invalid daily commitment.");
      }

      return {
        step,
        value: Number(values[0])
      };

    default:
      throw new Error("Invalid onboarding step.");
  }
}

export async function handleOnboardingInteraction(
  interaction: StringSelectMenuInteraction
): Promise<boolean> {

  const [prefix, step] =
    interaction.customId.split(":");

  if (prefix !== ONBOARDING_CUSTOM_ID_PREFIX) {
    return false;
  }

  await interaction.deferUpdate();

  try {

    const update = parseOnboardingUpdate(
      step,
      interaction.values
    );

    const profile = await onboardingService.submitStep(
      interaction.user.id,
      update
    );

    await interaction.editReply(
      buildOnboardingMessage(profile)
    );

  } catch (error) {

    console.error("Onboarding interaction failed:", error);

    await interaction.followUp({
      content:
        "Unable to update onboarding. Please use /start to resume.",
      flags: MessageFlags.Ephemeral
    });
  }

  return true;
}