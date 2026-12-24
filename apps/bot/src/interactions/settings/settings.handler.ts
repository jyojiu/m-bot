import { MessageFlags } from "discord.js";

import type {
  ButtonInteraction,
  StringSelectMenuInteraction
} from "discord.js";

import { ExperienceLevel } from "@m-bot/database";

import { settingsService } from "../../services/index.js";

import type {
  SettingsField,
  SettingsUpdate
} from "../../types/index.js";

import {
  SETTINGS_FIELDS,
  SETTINGS_CUSTOM_ID_PREFIX
} from "../../constants/index.js";

import {
  buildSettingsMenu,
  buildSettingsEditor
} from "./settings.components.js";

function isSettingsField(
  value: string
): value is SettingsField {

  return SETTINGS_FIELDS.some(
    field => field.value === value
  );
}

function parseSettingsUpdate(
  field: SettingsField,
  values: string[]
): SettingsUpdate {

  switch (field) {

    case "experienceLevel": {
      const level = Object.values(ExperienceLevel)
        .find(item => item === values[0]);

      if (!level || values.length !== 1) {
        throw new Error("Invalid experience level.");
      }

      return {
        field,
        value: level
      };
    }

    case "preferredLanguages":
    case "interests":
    case "learningGoals":

      return {
        field,
        value: values
      };

    case "dailyLearningMinutes":

      if (values.length !== 1) {
        throw new Error("Invalid daily commitment.");
      }

      return {
        field,
        value: Number(values[0])
      };

    case "timezone":

      if (values.length !== 1 || !values[0]) {
        throw new Error("Invalid timezone.");
      }

      return {
        field,
        value: values[0]
      };
  }
}

export async function handleSettingsInteraction(
  interaction: StringSelectMenuInteraction | ButtonInteraction
): Promise<boolean> {

  const [prefix, action, field] =
    interaction.customId.split(":");

  if (prefix !== SETTINGS_CUSTOM_ID_PREFIX) {
    return false;
  }

  await interaction.deferUpdate();

  try {

    const profile = await settingsService.getProfile(
      interaction.user.id
    );

    if (!profile || !profile.onboardingCompleted) {
      throw new Error("Please complete onboarding first.");
    }

    if (action === "back" && interaction.isButton()) {

      await interaction.editReply(
        buildSettingsMenu(profile)
      );

      return true;
    }

    if (
      action === "select" &&
      interaction.isStringSelectMenu()
    ) {

      const selectedField = interaction.values[0];

      if (!selectedField || !isSettingsField(selectedField)) {
        throw new Error("Invalid settings field.");
      }

      await interaction.editReply(
        buildSettingsEditor(profile, selectedField)
      );

      return true;
    }

    if (
      action === "update" &&
      interaction.isStringSelectMenu()
    ) {

      if (!field || !isSettingsField(field)) {
        throw new Error("Invalid settings field.");
      }

      const update = parseSettingsUpdate(
        field,
        interaction.values
      );

      const updatedProfile =
        await settingsService.updateSettings(
          interaction.user.id,
          update
        );

      await interaction.editReply(
        buildSettingsMenu(updatedProfile, true)
      );

      return true;
    }

    throw new Error("Unknown settings action.");

  } catch (error) {

    console.error("Settings interaction failed:", error);

    await interaction.followUp({
      content: "Unable to update settings. Please use /settings again.",
      flags: MessageFlags.Ephemeral
    });
  }

  return true;
}