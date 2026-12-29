
import {

  SlashCommandBuilder,

  MessageFlags,

  EmbedBuilder

} from "discord.js";

import {

  AIError

} from "@m-bot/ai";

import type {

  Command

} from "../types/index.js";

import {

  mentorService

} from "../services/index.js";

import {

  MENTOR_CONSTANTS

} from "../constants/index.js";

import {

  getAIErrorMessage,

  formatAIResponse

} from "../utils/index.js";

const ask: Command = {

  data: new SlashCommandBuilder()

    .setName("ask")

    .setDescription(
      "Ask TARS a programming or software engineering question."
    )

    .addStringOption(option =>

      option

        .setName("question")

        .setDescription(
          "What technical concept would you like to understand?"
        )

        .setRequired(true)

        .setMinLength(
          MENTOR_CONSTANTS.MIN_QUESTION_LENGTH
        )

        .setMaxLength(
          MENTOR_CONSTANTS.MAX_QUESTION_LENGTH
        )
    ),

  async execute(interaction) {

    // Acknowledge the interaction before performing
    // database operations or AI requests.

    await interaction.deferReply({

      flags: MessageFlags.Ephemeral
    });

    try {

      const question =
        interaction.options.getString(

          "question",

          true
        );

      // Display loading state.

      const loadingEmbed =
        new EmbedBuilder()

          .setColor(0x5865F2)

          .setTitle("🧠 TARS is thinking")

          .setDescription(
            "Please wait while your AI mentor prepares an answer."
          )

          .setFooter({

            text:
              MENTOR_CONSTANTS.FOOTER_TEXT
          });

      await interaction.editReply({

        embeds: [loadingEmbed]
      });

      // Send the question through the mentor service.

      const response =
        await mentorService.ask({

          discordId: interaction.user.id,

          question,

          requestId: interaction.id
        });

      // Format the provider response.
      const formatted =
        formatAIResponse(response);

      // Notify the user if the AI response succeeded
      // but conversation memory could not be saved.

      if (response.memoryStatus === "NOT_SAVED") {

        formatted.content +=

          "\n\n⚠️ This answer was generated, but it could not be saved to conversation memory.";
      }

      // Replace the loading state with the answer.

      await interaction.editReply({

        content: formatted.content,

        files: formatted.files ?? [],

        allowedMentions:
          formatted.allowedMentions,

        embeds: [],

        components: []
      });

    } catch (error) {

      // Log metadata only.

      console.warn(

        "[TARS Mentor] Request failed",

        {
          interactionId: interaction.id,

          errorCode:
            error instanceof AIError
              ? error.code
              : "MENTOR_REQUEST_FAILED"
        }
      );

      const errorEmbed =
        new EmbedBuilder()

          .setColor(0xED4245)

          .setTitle("❌ Unable to answer")

          .setDescription(

            getAIErrorMessage(error)
          )

          .setFooter({

            text:
              MENTOR_CONSTANTS.FOOTER_TEXT
          });

      await interaction.editReply({

        content: null,

        embeds: [errorEmbed],

        components: [],

        allowedMentions: {
          parse: []
        }
      });
    }
  }
};

export default ask;
