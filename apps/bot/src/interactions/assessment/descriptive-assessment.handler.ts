
import {

  MessageFlags,

  EmbedBuilder

} from "discord.js";

import type {

  ButtonInteraction,

  ModalSubmitInteraction

} from "discord.js";

import {

  assessmentService

} from "../../services/index.js";

import {

  DESCRIPTIVE_ASSESSMENT_CONSTANTS as LIMITS

} from "../../constants/index.js";

import {

  getAIErrorMessage

} from "../../utils/index.js";

import {

  buildDescriptiveAnswerModal,

  buildDescriptiveEvaluationResult

} from "./descriptive-assessment.components.js";


export async function handleDescriptiveAssessmentInteraction(

  interaction:
    | ButtonInteraction
    | ModalSubmitInteraction

): Promise<boolean> {

  const [

    prefix,

    questionId,

    ownerId

  ] = interaction.customId.split(":");

  const isWriteAction =
    prefix === LIMITS.WRITE_BUTTON_PREFIX;

  const isSubmitAction =
    prefix === LIMITS.SUBMIT_MODAL_PREFIX;

  if (!isWriteAction && !isSubmitAction) {

    return false;
  }

  if (

    ownerId !== interaction.user.id ||

    !questionId

  ) {

    await interaction.reply({

      content:
        "This assessment interaction is unavailable.",

      flags: MessageFlags.Ephemeral
    });

    return true;
  }

  // Step 1: Open the written-answer modal.

  if (

    isWriteAction &&

    interaction.isButton()

  ) {

    await interaction.showModal(

      buildDescriptiveAnswerModal(

        questionId,

        interaction.user.id
      )
    );

    return true;
  }

  // Step 2: Handle modal submission.

  if (

    isSubmitAction &&

    interaction.isModalSubmit()

  ) {

    await interaction.deferReply({

      flags: MessageFlags.Ephemeral
    });

    try {

      const answer =
        interaction.fields.getTextInputValue(

          "written-answer"
        );

      const loadingEmbed =
        new EmbedBuilder()

          .setColor(0xFEE75C)

          .setTitle(
            "🧠 Evaluating your answer"
          )

          .setDescription(

            "TARS is reviewing your technical explanation against the assessment rubric."
          );

      await interaction.editReply({

        embeds: [loadingEmbed]
      });

      const result =
        await assessmentService
          .evaluateWrittenAnswer(

            interaction.user.id,

            questionId,

            answer,

            interaction.id
          );

      await interaction.editReply(

        buildDescriptiveEvaluationResult(
          result
        )
      );

    } catch (error) {

      console.warn(

        "[Assessment] Written evaluation failed.",

        {
          interactionId: interaction.id
        }
      );

      await interaction.editReply({

        content: [

          getAIErrorMessage(error),

          "Use `/assessment next` to resume an unanswered question."

        ].join("\n\n"),

        embeds: [],

        components: [],

        allowedMentions: {
          parse: []
        }
      });
    }

    return true;
  }

  return false;
}
