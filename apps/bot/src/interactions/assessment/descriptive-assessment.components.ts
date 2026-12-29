
import {

  ActionRowBuilder,

  ButtonBuilder,

  ButtonStyle,

  EmbedBuilder,

  LabelBuilder,

  ModalBuilder,

  TextInputBuilder,

  TextInputStyle

} from "discord.js";

import {

  AssessmentStatus

} from "@m-bot/database";

import type {

  AssessmentSessionView,

  AssessmentQuestionView

} from "@m-bot/database";

import {

  ASSESSMENT_CONSTANTS,

  DESCRIPTIVE_ASSESSMENT_CONSTANTS as LIMITS

} from "../../constants/index.js";

import type {

  AssessmentService

} from "../../services/assessment.service.js";


type WrittenEvaluationResult =
  Awaited<
    ReturnType<
      AssessmentService["evaluateWrittenAnswer"]
    >
  >;


export function buildDescriptiveQuestion(

  session: AssessmentSessionView,

  question: AssessmentQuestionView,

  discordId: string

) {

  const embed =
    new EmbedBuilder()

      .setColor(0x5865F2)

      .setTitle(
        "🧠 Descriptive Assessment"
      )

      .setDescription(

        [

          `**Topic:** ${session.topic}`,

          `**Difficulty:** ${question.difficulty}`,

          `**Question ${question.position} of ${session.questionCount}**`,

          "",

          question.question,

          "",

          "Write an explanation in your own words."

        ].join("\n")
      )

      .setFooter({

        text:
          ASSESSMENT_CONSTANTS.FOOTER_TEXT
      });

  const button =
    new ButtonBuilder()

      .setCustomId(

        [

          LIMITS.WRITE_BUTTON_PREFIX,

          question.id,

          discordId

        ].join(":")
      )

      .setLabel("Write answer")

      .setEmoji("✏️")

      .setStyle(ButtonStyle.Primary);

  const row =
    new ActionRowBuilder<ButtonBuilder>()

      .addComponents(button);

  return {

    embeds: [embed],

    components: [row],

    allowedMentions: {
      parse: [] as []
    }
  };
}


export function buildDescriptiveAnswerModal(

  questionId: string,

  discordId: string

): ModalBuilder {

  const input =
    new TextInputBuilder()

      .setCustomId("written-answer")

      .setStyle(TextInputStyle.Paragraph)

      .setPlaceholder(
        "Explain the concept in your own words..."
      )

      .setRequired(true)

      .setMinLength(
        LIMITS.MIN_ANSWER_LENGTH
      )

      .setMaxLength(
        LIMITS.MAX_ANSWER_LENGTH
      );

  const label =
    new LabelBuilder()

      .setLabel("Your technical explanation")

      .setTextInputComponent(input);

  return new ModalBuilder()

    .setCustomId(

      [

        LIMITS.SUBMIT_MODAL_PREFIX,

        questionId,

        discordId

      ].join(":")
    )

    .setTitle("Submit your answer")

    .addLabelComponents(label);
}


export function buildDescriptiveEvaluationResult(
  result: WrittenEvaluationResult
) {

  const score =
    result.score;

  const color =

    score >= 8

      ? 0x57F287

      : score >= 5

        ? 0xFEE75C

        : 0xED4245;

  const rubricText =
    result.rubric.map(

      (criterion, index) =>

        `**${result.rubricScores[index] ?? 0}/2** — ${criterion}`

    ).join("\n");

  const embed =
    new EmbedBuilder()

      .setColor(color)

      .setTitle("📝 Answer Evaluated")

      .addFields(

        {

          name: "Score",

          value: `**${score}/10**`,

          inline: true
        },

        {

          name: "Progress",

          value:
            `${result.session.answeredCount}/${result.session.questionCount}`,

          inline: true
        },

        {

          name: "Rubric breakdown",

          value: rubricText
        },

        {

          name: "Feedback",

          value: result.feedback
        },

        {

          name: "Reference answer",

          value: result.referenceAnswer
        }
      )

      .setFooter({

        text:
          ASSESSMENT_CONSTANTS.FOOTER_TEXT
      });

  if (result.misconceptions.length > 0) {

    embed.addFields({

      name: "Concepts to improve",

      value:
        result.misconceptions.map(

          item => `• ${item}`

        ).join("\n")
    });
  }

  if (

    result.session.status ===
      AssessmentStatus.COMPLETED

  ) {

    const maximum =
      result.session.questionCount *
      LIMITS.MAX_QUESTION_SCORE;

    const percentage =
      Math.round(

        result.session.pointsEarned /

        maximum *

        100
      );

    embed.addFields({

      name: "🏆 Assessment completed",

      value: [

        `Final score: **${result.session.pointsEarned}/${maximum}**`,

        `Percentage: **${percentage}%**`

      ].join("\n")
    });

  } else {

    embed.addFields({

      name: "Next question",

      value: [

        `Difficulty: **${result.session.nextDifficulty}**`,

        "Use `/assessment next` to continue."

      ].join("\n")
    });
  }

  return {

    embeds: [embed],

    components: [],

    allowedMentions: {
      parse: [] as []
    }
  };
}
