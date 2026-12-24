import {
  Client,
  Collection,
  Events,
  MessageFlags
} from "discord.js";

import { Command } from "../types/index.js";

import {
  handleOnboardingInteraction,
  handleSettingsInteraction
} from "../interactions/index.js";

export function registerInteractionEvent(
  client: Client,
  commands: Collection<string, Command>
) {
  client.on(Events.InteractionCreate, async (interaction) => {

    if (interaction.isStringSelectMenu()) {

      if (await handleOnboardingInteraction(interaction)) {
        return;
      }

      if (await handleSettingsInteraction(interaction)) {
        return;
      }

      return;
    }

    if (interaction.isButton()) {

      if (await handleSettingsInteraction(interaction)) {
        return;
      }

      return;
    }

    if (!interaction.isChatInputCommand()) {
      return;
    }

    const command = commands.get(interaction.commandName);

    if (!command) return;

    try {
      await command.execute(interaction);
    } catch (error) {
      console.error(`Command error: ${interaction.commandName}`, error);

      const response = {
        content: "Something went wrong while executing this command.",
        ephemeral: true
      };

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(response);
      } else {
        await interaction.reply(response);
      }
    }
  });
}