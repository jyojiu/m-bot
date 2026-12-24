import {
  ActionRowBuilder,
  EmbedBuilder,
  StringSelectMenuBuilder
} from "discord.js";

import {
  OnboardingStep
} from "@m-bot/database";

import type {
  DeveloperProfile
} from "@m-bot/database";

import {
  EXPERIENCE_LEVELS,
  PROGRAMMING_LANGUAGES,
  TECHNICAL_INTERESTS,
  LEARNING_GOALS,
  DAILY_COMMITMENTS,
  ONBOARDING_CUSTOM_ID_PREFIX
} from "../../constants/index.js";

interface OnboardingOption {
  label: string;
  value: string;
  description?: string;
  emoji?: string;
}

function toOptions(
  values: readonly string[]
): OnboardingOption[] {
  return values.map(value => ({
    label: value,
    value
  }));
}

function createStep(
  step: OnboardingStep,
  stepNumber: number,
  title: string,
  description: string,
  options: OnboardingOption[],
  multiple = false
) {
  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle(title)
    .setDescription(description)
    .addFields({
      name: "Onboarding progress",
      value:
        "🟦".repeat(stepNumber) +
        "⬜".repeat(5 - stepNumber) +
        ` ${stepNumber}/5`
    })
    .setFooter({
      text: "TARS • Developer Onboarding"
    });

  const menu = new StringSelectMenuBuilder()
    .setCustomId(
      `${ONBOARDING_CUSTOM_ID_PREFIX}:${step}`
    )
    .setPlaceholder(
      multiple
        ? "Select one or more options"
        : "Select an option"
    )
    .setMinValues(1)
    .setMaxValues(multiple ? options.length : 1)
    .addOptions(options);

  const row =
    new ActionRowBuilder<StringSelectMenuBuilder>()
      .addComponents(menu);

  return {
    embeds: [embed],
    components: [row]
  };
}

export function buildOnboardingMessage(
  profile: DeveloperProfile
) {
  switch (profile.onboardingStep) {

    case OnboardingStep.EXPERIENCE_LEVEL:
      return createStep(
        profile.onboardingStep,
        1,
        "🌱 Experience Level",
        "What is your current programming experience?",
        EXPERIENCE_LEVELS
      );

    case OnboardingStep.PROGRAMMING_LANGUAGES:
      return createStep(
        profile.onboardingStep,
        2,
        "💻 Programming Languages",
        "Which programming languages do you use or want to learn?",
        toOptions(PROGRAMMING_LANGUAGES),
        true
      );

    case OnboardingStep.TECHNICAL_INTERESTS:
      return createStep(
        profile.onboardingStep,
        3,
        "🧠 Technical Interests",
        "Which technical areas interest you?",
        toOptions(TECHNICAL_INTERESTS),
        true
      );

    case OnboardingStep.LEARNING_GOALS:
      return createStep(
        profile.onboardingStep,
        4,
        "🎯 Learning Goals",
        "What would you like to achieve with TARS?",
        toOptions(LEARNING_GOALS),
        true
      );

    case OnboardingStep.DAILY_COMMITMENT:
      return createStep(
        profile.onboardingStep,
        5,
        "⏳ Daily Commitment",
        "How much time can you dedicate to learning daily?",
        DAILY_COMMITMENTS.map(minutes => ({
          label: `${minutes} minutes`,
          value: String(minutes)
        }))
      );

    case OnboardingStep.COMPLETED:

      return {
        embeds: [
          new EmbedBuilder()
            .setColor(0x57F287)
            .setTitle("🎉 Onboarding Completed!")
            .setDescription(
              "Your developer profile is ready. Welcome to TARS!"
            )
            .addFields(
              {
                name: "Experience Level",
                value: profile.experienceLevel
              },
              {
                name: "Programming Languages",
                value: profile.preferredLanguages.join(", ") || "None"
              },
              {
                name: "Technical Interests",
                value: profile.interests.join(", ") || "None"
              },
              {
                name: "Learning Goals",
                value: profile.learningGoals.join(", ") || "None"
              },
              {
                name: "Daily Commitment",
                value: `${profile.dailyLearningMinutes} minutes`
              }
            )
            .setFooter({
              text: "TARS • Your AI Developer Companion"
            })
            .setTimestamp()
        ],
        components: []
      };

    default:
      throw new Error("Unknown onboarding step.");
  }
}