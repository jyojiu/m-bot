import {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags
} from "discord.js";

import type { Command } from "../types/index.js";

import { userService } from "../services/index.js";

import {
  buildOnboardingMessage
} from "../interactions/index.js";

const start: Command = {

  data: new SlashCommandBuilder()
    .setName("start")
    .setDescription(
      "Start or resume your personalized developer journey."
    ),

  async execute(interaction) {

    await interaction.deferReply({
      flags: MessageFlags.Ephemeral
    });

    const discordUser = interaction.user;

    const result = await userService.registerUser({
      discordId: discordUser.id,
      username: discordUser.username,
      displayName: discordUser.displayName,
      avatarUrl: discordUser.displayAvatarURL()
    });

    if (!result.user.profile) {
      await interaction.editReply({
        content: "Unable to load your developer profile."
      });

      return;
    }

    if (result.onboardingCompleted) {

      const embed = new EmbedBuilder()
        .setColor(0x57F287)
        .setTitle("Welcome back!")
        .setDescription(
          `Hey ${discordUser.displayName}! Ready to continue your developer journey?`
        )
        .setThumbnail(discordUser.displayAvatarURL())
        .setFooter({
          text: "TARS • AI Developer Companion"
        })
        .setTimestamp();

      await interaction.editReply({
        embeds: [embed]
      });

      return;
    }

    await interaction.editReply(
      buildOnboardingMessage(result.user.profile)
    );
  }
};

export default start;