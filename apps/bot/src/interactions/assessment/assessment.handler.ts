
import {

  MessageFlags

} from "discord.js";

import type {

  ButtonInteraction

} from "discord.js";

import {

  assessmentService

} from "../../services/index.js";

import {

  ASSESSMENT_CONSTANTS

} from "../../constants/index.js";

import {

  getAIErrorMessage

} from "../../utils/index.js";

import {

  buildAssessmentAnswer

} from "./assessment.components.js";


export async function handleAssessmentInteraction(
  interaction: ButtonInteraction
): Promise<boolean> {

  const [

    prefix,

    questionId,

    selectedValue,

    ownerId

  ] = interaction.customId.split(":");

  if (

    prefix !==
      ASSESSMENT_CONSTANTS.CUSTOM_ID_PREFIX

  ) {

    return false;
  }

  if (ownerId !== interaction.user.id) {

    await interaction.reply({

      content:
        "This assessment does not belong to you.",

      flags: MessageFlags.Ephemeral
    });

    return true;
  }

  if (

    !questionId ||

    !selectedValue ||

    !/^[0-3]$/.test(selectedValue)

  ) {

    await interaction.reply({

      content: "Invalid assessment answer.",

      flags: MessageFlags.Ephemeral
    });

    return true;
  }

  await interaction.deferUpdate();

  try {

    const result =
      await assessmentService.answer(

        interaction.user.id,

        questionId,

        Number(selectedValue)
      );

    await interaction.editReply(

      buildAssessmentAnswer(result)
    );

  } catch (error) {

    console.warn(

      "[Assessment] Answer submission failed.",

      {
        interactionId: interaction.id
      }
    );

    await interaction.followUp({

      content:
        getAIErrorMessage(error),

      flags: MessageFlags.Ephemeral,

      allowedMentions: {
        parse: []
      }
    });
  }

  return true;
}
