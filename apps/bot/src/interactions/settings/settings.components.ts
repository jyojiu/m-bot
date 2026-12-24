import {
  ActionRowBuilder,
  EmbedBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle
} from "discord.js";

import type { DeveloperProfile } from "@m-bot/database";
import type { SettingsField } from "../../types/index.js";

import {
  SETTINGS_FIELDS,
  SUPPORTED_TIMEZONES,
  SETTINGS_CUSTOM_ID_PREFIX,
  EXPERIENCE_LEVELS,
  PROGRAMMING_LANGUAGES,
  TECHNICAL_INTERESTS,
  LEARNING_GOALS,
  DAILY_COMMITMENTS
} from "../../constants/index.js";


interface SettingsOption {
  label: string;
  value: string;
  description?: string;
  emoji?: string;
}

function toOptions(
  values: readonly string[]
): SettingsOption[] {
  return values.map(value => ({
    label: value,
    value
  }));
}

export function buildSettingsMenu(
  profile: DeveloperProfile,
  updated = false
) {

  const embed = new EmbedBuilder()
    .setColor(updated ? 0x57F287 : 0x5865F2)
    .setTitle("⚙️ Developer Settings")
    .setDescription(
      updated
        ? "✅ Preferences updated successfully."
        : "Select a preference to customize your learning experience."
    )
    .addFields(
      {
        name: "Experience Level",
        value: profile.experienceLevel,
        inline: true
      },
      {
        name: "Daily Commitment",
        value: `${profile.dailyLearningMinutes} minutes`,
        inline: true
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
        name: "Timezone",
        value: profile.timezone
      }
    )
    .setFooter({
      text: "TARS • Developer Settings"
    });

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`${SETTINGS_CUSTOM_ID_PREFIX}:select`)
    .setPlaceholder("Choose a setting to edit")
    .addOptions(SETTINGS_FIELDS);

  const row =
    new ActionRowBuilder<StringSelectMenuBuilder>()
      .addComponents(menu);

  return {
    embeds: [embed],
    components: [row]
  };
}

export function buildSettingsEditor(
  profile: DeveloperProfile,
  field: SettingsField
) {

  let options: SettingsOption[];
  let selectedValues: string[];
  let multiple = false;

  switch (field) {

    case "experienceLevel":
      options = EXPERIENCE_LEVELS;
      selectedValues = [profile.experienceLevel];
      break;

    case "preferredLanguages":
      options = toOptions(PROGRAMMING_LANGUAGES);
      selectedValues = profile.preferredLanguages;
      multiple = true;
      break;

    case "interests":
      options = toOptions(TECHNICAL_INTERESTS);
      selectedValues = profile.interests;
      multiple = true;
      break;

    case "learningGoals":
      options = toOptions(LEARNING_GOALS);
      selectedValues = profile.learningGoals;
      multiple = true;
      break;

    case "dailyLearningMinutes":
      options = DAILY_COMMITMENTS.map(minutes => ({
        label: `${minutes} minutes`,
        value: String(minutes)
      }));

      selectedValues = [
        String(profile.dailyLearningMinutes)
      ];

      break;

    case "timezone":
      options = toOptions(SUPPORTED_TIMEZONES);
      selectedValues = [profile.timezone];
      break;

    default:
      throw new Error("Invalid settings field.");
  }

  const setting = SETTINGS_FIELDS.find(
    item => item.value === field
  );

  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle(`Edit ${setting?.label ?? field}`)
    .setDescription(
      "Select your preferences. Changes are saved automatically."
    )
    .setFooter({
      text: "TARS • Developer Settings"
    });

  const menu = new StringSelectMenuBuilder()
    .setCustomId(
      `${SETTINGS_CUSTOM_ID_PREFIX}:update:${field}`
    )
    .setPlaceholder("Choose your preferences")
    .setMinValues(1)
    .setMaxValues(multiple ? options.length : 1)
    .addOptions(
      options.map(option => ({
        ...option,
        default: selectedValues.includes(option.value)
      }))
    );

  const selectRow =
    new ActionRowBuilder<StringSelectMenuBuilder>()
      .addComponents(menu);

  const backButton = new ButtonBuilder()
    .setCustomId(`${SETTINGS_CUSTOM_ID_PREFIX}:back`)
    .setLabel("Back")
    .setEmoji("⬅️")
    .setStyle(ButtonStyle.Secondary);

  const buttonRow =
    new ActionRowBuilder<ButtonBuilder>()
      .addComponents(backButton);

  return {
    embeds: [embed],
    components: [selectRow, buttonRow]
  };
}