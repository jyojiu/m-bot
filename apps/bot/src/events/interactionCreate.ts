
import {
  Client,
  Collection,
  Events,
  MessageFlags
} from "discord.js";

import type {
  Command
} from "../types/index.js";

import {

  handleDescriptiveAssessmentInteraction

} from "../interactions/assessment/index.js";

import {
  handleOnboardingInteraction,
  handleSettingsInteraction,
  handleAIInteraction,
  handleAIConnectionTestInteraction
} from "../interactions/index.js";

import {

  handleAssessmentInteraction

} from "../interactions/assessment/index.js";


export function registerInteractionEvent(
  client: Client,

  commands: Collection<string, Command>
) {

  client.on(
    Events.InteractionCreate,

    async interaction => {

      try {

        /**
         * Handle modal submissions.
         */
        if (interaction.isModalSubmit()) {

          if (
            await handleDescriptiveAssessmentInteraction(
              interaction
            )
          ) {

            return;
          }

          if (
            await handleAIInteraction(
              interaction
            )
          ) {
            return;
          }

          return;
        }

        /**
         * Handle string select menus.
         */
        if (interaction.isStringSelectMenu()) {

          if (
            await handleAIConnectionTestInteraction(
              interaction
            )
          ) {

            return;
          }
          if (
            await handleAIInteraction(
              interaction
            )
          ) {
            return;
          }

          if (
            await handleOnboardingInteraction(
              interaction
            )
          ) {
            return;
          }

          if (
            await handleSettingsInteraction(
              interaction
            )
          ) {
            return;
          }

          return;
        }

        /**
         * Handle buttons.
         */
        if (interaction.isButton()) {

          if (
            await handleDescriptiveAssessmentInteraction(
              interaction
            )
          ) {

            return;
          }

          if (
            await handleAssessmentInteraction(
              interaction
            )
          ) {

            return;
          }
          if (
            await handleAIInteraction(
              interaction
            )
          ) {
            return;
          }

          if (
            await handleSettingsInteraction(
              interaction
            )
          ) {
            return;
          }

          return;
        }

        /**
         * Handle chat input commands.
         */
        if (!interaction.isChatInputCommand()) {
          return;
        }

        const command =
          commands.get(
            interaction.commandName
          );

        if (!command) {
          return;
        }

        await command.execute(interaction);

      } catch (error) {

        // Avoid logging raw interaction payloads
        // because modal submissions can contain credentials.

        console.error("[Interaction Error]", {
          type: interaction.type,

          errorName:
            error instanceof Error
              ? error.name
              : "UnknownError"
        });

        if (!interaction.isRepliable()) {
          return;
        }

        const response = {
          content:
            "Something went wrong while processing this interaction.",

          flags:
            MessageFlags.Ephemeral as const
        };

        try {

          if (
            interaction.deferred ||
            interaction.replied
          ) {

            await interaction.followUp(response);

          } else {

            await interaction.reply(response);
          }

        } catch {

          // The interaction token may have expired.

          console.warn(
            "[Interaction] Unable to send error response."
          );
        }
      }
    }
  );
}
