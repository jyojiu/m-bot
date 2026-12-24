import {
  SlashCommandBuilder,
  MessageFlags
} from "discord.js";

import type { Command } from "../types/index.js";

import { settingsService } from "../services/index.js";

import {
  buildSettingsMenu
} from "../interactions/index.js";

const settings: Command = {

  data: new SlashCommandBuilder()
    .setName("settings")
    .setDescription("Manage your developer preferences."),

  async execute(interaction) {

    await interaction.deferReply({
      flags: MessageFlags.Ephemeral
    });

    const profile = await settingsService.getProfile(
      interaction.user.id
    );

    if (!profile) {

      await interaction.editReply({
        content: "You haven't registered yet. Use `/start`."
      });

      return;
    }

    if (!profile.onboardingCompleted) {

      await interaction.editReply({
        content: "Complete your onboarding using `/start` first."
      });

      return;
    }

    await interaction.editReply(
      buildSettingsMenu(profile)
    );
  }
};

export default settings;