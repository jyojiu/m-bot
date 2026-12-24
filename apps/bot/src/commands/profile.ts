import {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags
} from "discord.js";

import type { Command } from "../types/index.js";
import { userService } from "../services/index.js";

const profile: Command = {
  data: new SlashCommandBuilder()
    .setName("profile")
    .setDescription("View your developer profile."),

  async execute(interaction) {
    await interaction.deferReply({
      flags: MessageFlags.Ephemeral
    });

    const user = await userService.getUser(
      interaction.user.id
    );

    if (!user || !user.profile) {
      await interaction.editReply({
        content: "You haven't registered yet. Use `/start` to begin."
      });

      return;
    }

    if (!user.profile.onboardingCompleted) {
      await interaction.editReply({
        content: "Your onboarding is incomplete. Use `/start` to resume."
      });

      return;
    }

    const developerProfile = user.profile;

    const formatList = (values: string[]): string =>
      values.length > 0
        ? values.join(", ")
        : "Not specified";

    const formatLevel = (level: string): string =>
      level.charAt(0).toUpperCase() +
      level.slice(1).toLowerCase();

    const embed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle(`${interaction.user.displayName}'s Developer Profile`)
      .setThumbnail(interaction.user.displayAvatarURL())
      .setDescription(
        "Your personalized developer journey with TARS."
      )
      .addFields(
        {
          name: "🌱 Experience Level",
          value: formatLevel(developerProfile.experienceLevel),
          inline: true
        },
        {
          name: "⏳ Daily Commitment",
          value: `${developerProfile.dailyLearningMinutes} minutes`,
          inline: true
        },
        {
          name: "💻 Programming Languages",
          value: formatList(
            developerProfile.preferredLanguages
          )
        },
        {
          name: "🧠 Technical Interests",
          value: formatList(
            developerProfile.interests
          )
        },
        {
          name: "🎯 Learning Goals",
          value: formatList(
            developerProfile.learningGoals
          )
        },
        {
          name: "📅 Member Since",
          value: `<t:${Math.floor(user.createdAt.getTime() / 1000)}:D>`,
          inline: true
        },
        {
          name: "📋 Onboarding",
          value: "Completed ✅",
          inline: true
        }
      )
      .setFooter({
        text: "TARS • AI Developer Companion"
      })
      .setTimestamp();

    await interaction.editReply({
      embeds: [embed]
    });
  }
};

export default profile;