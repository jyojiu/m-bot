
import {

    SlashCommandBuilder,

    MessageFlags

} from "discord.js";

import {

    AssessmentDifficulty,
    AssessmentMode

} from "@m-bot/database";

import type {

    Command

} from "../types/index.js";

import {

    assessmentService

} from "../services/index.js";

import {

    ASSESSMENT_CONSTANTS

} from "../constants/index.js";

import {

    buildAssessmentQuestion,

    buildAssessmentStatus

} from "../interactions/assessment/index.js";

import {

    getAIErrorMessage

} from "../utils/index.js";


const assessment: Command = {

    data: new SlashCommandBuilder()

        .setName("assessment")

        .setDescription(
            "Assess and improve your technical knowledge."
        )

        .addSubcommand(subcommand =>

            subcommand

                .setName("start")

                .setDescription(
                    "Start an adaptive technical assessment."
                )

                .addStringOption(option =>

                    option

                        .setName("topic")

                        .setDescription(
                            "Programming or software engineering topic."
                        )

                        .setRequired(true)

                        .setMinLength(1)

                        .setMaxLength(
                            ASSESSMENT_CONSTANTS.MAX_TOPIC_LENGTH
                        )
                )

                .addStringOption(option =>

                    option

                        .setName("difficulty")

                        .setDescription(
                            "Select your starting difficulty."
                        )

                        .setRequired(false)

                        .addChoices(

                            {

                                name: "Easy",

                                value:
                                    AssessmentDifficulty.EASY
                            },

                            {

                                name: "Medium",

                                value:
                                    AssessmentDifficulty.MEDIUM
                            },

                            {

                                name: "Hard",

                                value:
                                    AssessmentDifficulty.HARD
                            }
                        )
                )
                .addStringOption(option =>

                    option

                        .setName("mode")

                        .setDescription(
                            "Choose the assessment question format."
                        )

                        .setRequired(false)

                        .addChoices(

                            {
                                name: "Multiple Choice",
                                value: AssessmentMode.MCQ
                            },

                            {
                                name: "Descriptive",
                                value: AssessmentMode.DESCRIPTIVE
                            }
                        )
                )
        )

        .addSubcommand(subcommand =>

            subcommand

                .setName("next")

                .setDescription(
                    "Continue your active assessment."
                )
        )

        .addSubcommand(subcommand =>

            subcommand

                .setName("status")

                .setDescription(
                    "View your latest assessment progress."
                )
        )

        .addSubcommand(subcommand =>

            subcommand

                .setName("cancel")

                .setDescription(
                    "Cancel your active assessment."
                )
        ),

    async execute(interaction) {

        await interaction.deferReply({

            flags: MessageFlags.Ephemeral
        });

        let sessionStarted = false;

        try {

            const subcommand =
                interaction.options.getSubcommand();

            const discordId =
                interaction.user.id;

            switch (subcommand) {

                case "start": {

                    const topic =
                        interaction.options.getString(

                            "topic",

                            true
                        );

                    const difficultyInput =
                        interaction.options.getString(
                            "difficulty"
                        );

                    const modeInput =
                        interaction.options.getString("mode");

                    const mode =
                        modeInput === AssessmentMode.DESCRIPTIVE

                            ? AssessmentMode.DESCRIPTIVE

                            : AssessmentMode.MCQ;

                    const difficulty =
                        Object.values(AssessmentDifficulty)

                            .find(value =>
                                value === difficultyInput
                            )

                        ?? AssessmentDifficulty.EASY;

                    await assessmentService.start(

                        discordId,

                        topic,

                        difficulty,
                        mode
                    );

                    sessionStarted = true;

                    await interaction.editReply({

                        content:
                            "🧠 Generating your first assessment question..."
                    });

                    const result =
                        await assessmentService.next(

                            discordId,

                            interaction.id
                        );

                    await interaction.editReply({

                        content: null,

                        ...buildAssessmentQuestion(

                            result.session,

                            result.question,

                            discordId
                        )
                    });

                    return;
                }

                case "next": {

                    await interaction.editReply({

                        content:
                            "🧠 Preparing your assessment question..."
                    });

                    const result =
                        await assessmentService.next(

                            discordId,

                            interaction.id
                        );

                    await interaction.editReply({

                        content: null,

                        ...buildAssessmentQuestion(

                            result.session,

                            result.question,

                            discordId
                        )
                    });

                    return;
                }

                case "status": {

                    const session =
                        await assessmentService.getStatus(
                            discordId
                        );

                    if (!session) {

                        await interaction.editReply({

                            content:
                                "You haven't started an assessment yet."
                        });

                        return;
                    }

                    await interaction.editReply(

                        buildAssessmentStatus(session)
                    );

                    return;
                }

                case "cancel": {

                    const cancelled =
                        await assessmentService.cancel(
                            discordId
                        );

                    await interaction.editReply({

                        content:

                            cancelled

                                ? "✅ Your assessment has been cancelled."

                                : "You don't have an active assessment."
                    });

                    return;
                }
            }

        } catch (error) {

            console.warn(

                "[Assessment] Command failed.",

                {
                    interactionId: interaction.id
                }
            );

            const message =
                getAIErrorMessage(error);

            await interaction.editReply({

                content:

                    sessionStarted

                        ? `${message}\n\nYour assessment has been saved. Use \`/assessment next\` to resume.`

                        : message,

                embeds: [],

                components: [],

                allowedMentions: {
                    parse: []
                }
            });
        }
    }
};

export default assessment;
