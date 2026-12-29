
import {

  ActionRowBuilder,

  EmbedBuilder,

  StringSelectMenuBuilder,

  MessageFlags,

  escapeMarkdown

} from "discord.js";

import type {

  ChatInputCommandInteraction,

  StringSelectMenuInteraction

} from "discord.js";

import {

  AIConfigurationStatus

} from "@m-bot/ai";

import {

  aiConfigurationService

} from "../../services/index.js";

import {

  AI_PROVIDER_LABELS

} from "../../constants/index.js";

import type {

  AIConfigurationTestResult

} from "../../types/index.js";

const AI_TEST_CUSTOM_ID_PREFIX = "ai-test";

/**
 * Display the user's available configurations.
 */
export async function showAIConnectionTestMenu(
  interaction: ChatInputCommandInteraction
): Promise<void> {

  if (
    !interaction.deferred &&
    !interaction.replied
  ) {

    await interaction.deferReply({

      flags: MessageFlags.Ephemeral
    });
  }

  const result =
    await aiConfigurationService.getConfigurations(
      interaction.user.id
    );

  const configurations =
    result.configurations.filter(

      configuration =>
        configuration.status !==
        AIConfigurationStatus.DISABLED
    );

  const embed = new EmbedBuilder()

    .setColor(0x5865F2)

    .setTitle("🧪 AI Connection Test")

    .setFooter({

      text: "TARS • AI Configuration"
    });

  if (configurations.length === 0) {

    embed.setDescription(

      [
        "No configurations are available for testing.",
        "",
        "Use `/ai setup` to create one or `/ai enable` to enable a disabled configuration."
      ].join("\n")
    );

    await interaction.editReply({

      embeds: [embed],

      components: []
    });

    return;
  }

  embed.setDescription(

    [
      "Select the configuration you want to test.",
      "",
      "TARS will send a small request to the provider using your configured API key.",
      "",
      "The request counts toward your AI usage and may consume provider quota."
    ].join("\n")
  );

  const selectMenu =
    new StringSelectMenuBuilder()

      .setCustomId(
        `${AI_TEST_CUSTOM_ID_PREFIX}:${interaction.user.id}`
      )

      .setPlaceholder(
        "Choose an AI configuration"
      )

      .setMinValues(1)

      .setMaxValues(1)

      .addOptions(

        configurations.slice(0, 25).map(
          configuration => ({

            label: configuration.name.slice(0, 100),

            value: configuration.id,

            description:
              [
                AI_PROVIDER_LABELS[
                  configuration.provider
                ],

                configuration.status,

                configuration.model

              ].join(" • ").slice(0, 100)
          })
        )
      );

  const row =
    new ActionRowBuilder<StringSelectMenuBuilder>()

      .addComponents(selectMenu);

  await interaction.editReply({

    embeds: [embed],

    components: [row]
  });
}

/**
 * Build the completed connection-test response.
 */
function buildConnectionTestResult(
  result: AIConfigurationTestResult
) {

  const embed = new EmbedBuilder()

    .setColor(
      result.success
        ? 0x57F287
        : 0xED4245
    )

    .setTitle(

      result.success

        ? "✅ Connection successful"

        : "❌ Connection test failed"
    )

    .setDescription(result.message)

    .addFields(

      {
        name: "Provider",

        value:
          AI_PROVIDER_LABELS[result.provider],

        inline: true
      },

      {
        name: "Latency",

        value: `${result.latencyMs} ms`,

        inline: true
      },

      {
        name: "Model",

        value: escapeMarkdown(result.model)
      }
    )

    .setFooter({

      text: "TARS • AI Configuration"
    })

    .setTimestamp();

  if (result.success) {

    embed.addFields({

      name: "Next step",

      value: [
        "Your configuration is now validated.",
        "Use `/ai select` to set it as your default AI configuration."
      ].join("\n")
    });

  } else {

    if (result.errorCode) {

      embed.addFields({

        name: "Error code",

        value: result.errorCode
      });
    }

    embed.addFields({

      name: "Next step",

      value: [
        "Check your configuration or try again later.",
        "Use `/ai update` if your credentials or model need to be changed."
      ].join("\n")
    });
  }

  return {

    embeds: [embed],

    components: []
  };
}

/**
 * Handle connection-test menu interactions.
 */
export async function handleAIConnectionTestInteraction(
  interaction: StringSelectMenuInteraction
): Promise<boolean> {

  const [prefix, ownerId] =
    interaction.customId.split(":");

  if (
    prefix !== AI_TEST_CUSTOM_ID_PREFIX
  ) {

    return false;
  }

  // 1. Verify interaction ownership.

  if (ownerId !== interaction.user.id) {

    await interaction.reply({

      content:
        "This AI configuration menu does not belong to you.",

      flags: MessageFlags.Ephemeral
    });

    return true;
  }

  const configurationId =
    interaction.values[0];

  if (!configurationId) {

    await interaction.reply({

      content: "Select a valid configuration.",

      flags: MessageFlags.Ephemeral
    });

    return true;
  }

  // 2. Acknowledge the interaction before the AI request.

  await interaction.deferUpdate();

  try {

    // 3. Display testing state and remove the old menu.

    const loadingEmbed =
      new EmbedBuilder()

        .setColor(0xFEE75C)

        .setTitle("⏳ Testing AI connection")

        .setDescription(
          "Please wait while TARS connects to your AI provider."
        )

        .setFooter({

          text: "TARS • AI Configuration"
        });

    await interaction.editReply({

      embeds: [loadingEmbed],

      components: []
    });

    // 4. Execute the protected connection test.

    const result =
      await aiConfigurationService.testConfiguration(

        interaction.user.id,

        configurationId,

        interaction.id
      );

    // 5. Display the result.

    await interaction.editReply(

      buildConnectionTestResult(result)
    );

  } catch {

    // Avoid logging raw errors containing credential data.

    console.warn(
      "[AI Connection Test] Unable to complete request.",
      {
        interactionId: interaction.id
      }
    );

    const errorEmbed =
      new EmbedBuilder()

        .setColor(0xED4245)

        .setTitle("❌ Connection test unavailable")

        .setDescription(
          "The test could not be completed or its result could not be saved. Run `/ai test` again."
        );

    await interaction.editReply({

      embeds: [errorEmbed],

      components: []
    });
  }

  return true;
}
