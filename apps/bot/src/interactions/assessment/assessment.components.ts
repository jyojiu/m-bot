
import {

    ActionRowBuilder,

    ButtonBuilder,

    ButtonStyle,

    EmbedBuilder

} from "discord.js";

import {

    AssessmentStatus,

    AssessmentDifficulty,
    AssessmentMode,
    isDescriptivePosition

} from "@m-bot/database";

import type {

    AssessmentSessionView,

    AssessmentQuestionView

} from "@m-bot/database";
import {

    buildDescriptiveQuestion

} from "./descriptive-assessment.components.js";
import {

    ASSESSMENT_CONSTANTS,

    ASSESSMENT_OPTION_LABELS

} from "../../constants/index.js";

import type {

    AssessmentService

} from "../../services/assessment.service.js";

type AssessmentAnswerResult =
    Awaited<
        ReturnType<AssessmentService["answer"]>
    >;


function getDifficultyColor(
    difficulty: AssessmentDifficulty
): number {

    switch (difficulty) {

        case AssessmentDifficulty.EASY:
            return 0x57F287;

        case AssessmentDifficulty.MEDIUM:
            return 0xFEE75C;

        case AssessmentDifficulty.HARD:
            return 0xED4245;
    }
}


export function buildAssessmentQuestion(

    session: AssessmentSessionView,

    question: AssessmentQuestionView,

    discordId: string

) {

    if (

        isDescriptivePosition(session.mode, question.position)

    ) {

        return buildDescriptiveQuestion(

            session,

            question,

            discordId
        );
    }

    const optionsText =
        question.options.map((option, index) =>

            `**${ASSESSMENT_OPTION_LABELS[index]}.** ${option}`

        ).join("\n\n");

    const embed = new EmbedBuilder()

        .setColor(
            getDifficultyColor(question.difficulty)
        )

        .setTitle(
            "🧠 Technical Assessment"
        )

        .setDescription(
            [

                `**Topic:** ${session.topic}`,

                `**Difficulty:** ${question.difficulty}`,

                `**Question ${question.position} of ${session.questionCount}**`,

                "",

                question.question,

                "",

                optionsText

            ].join("\n")
        )

        .setFooter({

            text:
                ASSESSMENT_CONSTANTS.FOOTER_TEXT
        });

    const buttons =
        ASSESSMENT_OPTION_LABELS.map(
            (label, index) =>

                new ButtonBuilder()

                    .setCustomId(

                        [

                            ASSESSMENT_CONSTANTS.CUSTOM_ID_PREFIX,

                            question.id,

                            index,

                            discordId

                        ].join(":")
                    )

                    .setLabel(label)

                    .setStyle(ButtonStyle.Primary)
        );

    const row =
        new ActionRowBuilder<ButtonBuilder>()

            .addComponents(buttons);

    return {

        embeds: [embed],

        components: [row],

        allowedMentions: {
            parse: [] as []
        }
    };
}


export function buildAssessmentAnswer(
    result: AssessmentAnswerResult
) {

    const {

        session,

        isCorrect,

        correctIndex,

        options,

        explanation,

        concept

    } = result;

    const completed =
        session.status ===
        AssessmentStatus.COMPLETED;

    const correctOption =
        options[correctIndex] ?? "Unavailable";

    const embed = new EmbedBuilder()

        .setColor(
            isCorrect ? 0x57F287 : 0xED4245
        )

        .setTitle(

            isCorrect

                ? "✅ Correct answer!"

                : "❌ Incorrect answer"
        )

        .addFields(

            {

                name: "Correct answer",

                value:
                    `${ASSESSMENT_OPTION_LABELS[correctIndex]}. ${correctOption}`
            },

            {

                name: "Explanation",

                value: explanation
            },

            {

                name: "Concept assessed",

                value: concept
            },

            {

                name: "Score",

                value:
                    `${session.pointsEarned}/${session.answeredCount * 10}`,

                inline: true
            },

            {

                name: "Progress",

                value:
                    `${session.answeredCount}/${session.questionCount}`,

                inline: true
            }
        )

        .setFooter({

            text:
                ASSESSMENT_CONSTANTS.FOOTER_TEXT
        });

    if (completed) {

        const percentage =
            Math.round(

                session.pointsEarned /

                (session.questionCount * 10) *

                100
            );

        embed.addFields({

            name: "🏆 Assessment completed",

            value: [

                `Final score: **${session.pointsEarned}/${session.questionCount * 10}**`,

                `Score: **${percentage}%**`,

                "Use `/assessment start` to attempt another topic."

            ].join("\n")
        });

    } else {

        embed.addFields({

            name: "Next question",

            value: [

                `Difficulty: **${session.nextDifficulty}**`,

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


export function buildAssessmentStatus(
  session: AssessmentSessionView
) {

  const maximumAnsweredPoints =
    session.answeredCount * 10;

  const percentage =
    maximumAnsweredPoints > 0

      ? Math.round(

          session.pointsEarned /

          maximumAnsweredPoints *

          100
        )

      : 0;

  const embed =
    new EmbedBuilder()

      .setColor(0x5865F2)

      .setTitle("📊 Assessment Progress")

      .addFields(

        {
          name: "Topic",
          value: session.topic
        },

        {
          name: "Mode",
          value: session.mode,
          inline: true
        },

        {
          name: "Status",
          value: session.status,
          inline: true
        },

        {
          name: "Questions answered",
          value:
            `${session.answeredCount}/${session.questionCount}`,
          inline: true
        },

        {
          name: "Points earned",
          value:
            `${session.pointsEarned}/${maximumAnsweredPoints}`,
          inline: true
        },

        {
          name: "Current performance",
          value: session.answeredCount > 0

            ? `${percentage}%`

            : "Not assessed yet"
        }
      )

      .setFooter({

        text:
          ASSESSMENT_CONSTANTS.FOOTER_TEXT
      });

  if (
    session.status === AssessmentStatus.ACTIVE
  ) {

    embed.addFields({

      name: "Next difficulty",

      value: session.nextDifficulty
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
