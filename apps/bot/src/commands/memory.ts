
import {

  SlashCommandBuilder,

  EmbedBuilder,

  MessageFlags

} from "discord.js";

import type {

  Command

} from "../types/index.js";

import type {

  MentorMemoryStatus

} from "@m-bot/database";

import {

  MENTOR_MEMORY_LIMITS

} from "@m-bot/database";

import {

  mentorMemoryService

} from "../services/index.js";

import {

  getAIErrorMessage

} from "../utils/index.js";

const memory: Command = {

  data: new SlashCommandBuilder()

    .setName("memory")

    .setDescription(
      "Manage your private conversation memory."
    )

    .addSubcommand(subcommand =>

      subcommand

        .setName("status")

        .setDescription(
          "View your conversation memory status."
        )
    )

    .addSubcommand(subcommand =>

      subcommand

        .setName("enable")

        .setDescription(
          "Allow TARS to store and resend recent messages to your AI provider."
        )
    )

    .addSubcommand(subcommand =>

      subcommand

        .setName("clear")

        .setDescription(
          "Permanently delete your saved conversation history."
        )

        .addBooleanOption(option =>

          option

            .setName("confirm")

            .setDescription(
              "Confirm permanent deletion."
            )

            .setRequired(true)
        )
    )

    .addSubcommand(subcommand =>

      subcommand

        .setName("disable")

        .setDescription(
          "Disable memory and permanently delete saved history."
        )

        .addBooleanOption(option =>

          option

            .setName("confirm")

            .setDescription(
              "Confirm disabling memory and deleting history."
            )

            .setRequired(true)
        )
    ),

  async execute(interaction) {

    await interaction.deferReply({

      flags: MessageFlags.Ephemeral
    });

    try {

      const subcommand =
        interaction.options.getSubcommand();

      const discordId =
        interaction.user.id;

      let status: MentorMemoryStatus;

      let description: string;

      switch (subcommand) {

        case "status": {

          status =
            await mentorMemoryService.getStatus(

              discordId
            );

          description =
            "Manage how TARS remembers your previous conversations.";

          break;
        }

        case "enable": {

          status =
            await mentorMemoryService.enable(

              discordId
            );

          description = [

            "✅ Conversation memory is enabled.",

            "",

            "Future questions and answers will be stored in TARS and recent messages will be sent to your configured AI provider.",

            "",

            "Avoid submitting confidential information, passwords or credentials."

          ].join("\n");

          break;
        }

        case "clear": {

          const confirmed =
            interaction.options.getBoolean(

              "confirm",

              true
            );

          if (!confirmed) {

            await interaction.editReply({

              content:
                "Conversation history was not deleted."
            });

            return;
          }

          status =
            await mentorMemoryService.clear(

              discordId
            );

          description = [

            "✅ Your conversation history has been deleted.",

            "Future requests will start with a fresh conversation."

          ].join("\n");

          break;
        }

        case "disable": {

          const confirmed =
            interaction.options.getBoolean(

              "confirm",

              true
            );

          if (!confirmed) {

            await interaction.editReply({

              content:
                "Conversation memory remains unchanged."
            });

            return;
          }

          status =
            await mentorMemoryService.disable(

              discordId
            );

          description = [

            "✅ Conversation memory has been disabled.",

            "All saved conversation turns have been deleted from TARS."

          ].join("\n");

          break;
        }

        default: {

          await interaction.editReply({

            content:
              "Unknown memory command."
          });

          return;
        }
      }

      const embed =
        new EmbedBuilder()

          .setColor(

            status.enabled

              ? 0x57F287

              : 0x5865F2
          )

          .setTitle("🧠 Conversation Memory")

          .setDescription(description)

          .addFields(

            {
              name: "Memory status",

              value:
                status.enabled

                  ? "🟢 Enabled"

                  : "⚪ Disabled",

              inline: true
            },

            {
              name: "Saved turns",

              value:
                `${status.savedTurns} / ${
                  MENTOR_MEMORY_LIMITS.MAX_SAVED_TURNS
                }`,

              inline: true
            },

            {
              name: "Privacy controls",

              value: [

                "`/memory enable` — Enable persistent history.",

                "`/memory clear` — Delete previous conversations.",

                "`/memory disable` — Disable memory and delete history."

              ].join("\n")
            }
          )

          .setFooter({

            text: "TARS • Conversation Memory"
          })

          .setTimestamp();

      await interaction.editReply({

        embeds: [embed],

        allowedMentions: {
          parse: []
        }
      });

    } catch (error) {

      console.warn(

        "[Mentor Memory] Command failed.",

        {
          interactionId: interaction.id
        }
      );

      await interaction.editReply({

        content:
          getAIErrorMessage(error),

        embeds: [],

        allowedMentions: {
          parse: []
        }
      });
    }
  }
};

export default memory;
