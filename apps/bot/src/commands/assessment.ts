
import {

    SlashCommandBuilder,

    MessageFlags,
    EmbedBuilder,
    escapeMarkdown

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


import { assessmentInsightsService } from "../services/assessment-insights.service.js";
import type { ProficiencyInsight } from "../utils/assessment-insights.utils.js";

function safeLabel(value: string) {
    return escapeMarkdown(value.replace(/[\r\n]+/g, " ").slice(0, 90));
}

function insightLines(items: ProficiencyInsight[], limit = 5) {
    return items.slice(0, limit).map(item =>
        `**${safeLabel(item.name)}** — ${item.percentage}% · ${item.answers} answers · ${item.level}`
    ).join("\n").slice(0, 1024) || "Not enough evidence yet.";
}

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

        .addSubcommand(subcommand => subcommand
            .setName("history")
            .setDescription("View your past assessments.")
            .addIntegerOption(option => option.setName("page")
                .setDescription("History page").setMinValue(1).setMaxValue(10000)))
        .addSubcommand(subcommand => subcommand
            .setName("insights")
            .setDescription("View calculated proficiency, skill gaps and recommendations."))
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

                case "history": {
                    const page = interaction.options.getInteger("page") ?? 1;
                    const result = await assessmentInsightsService.history(discordId, page);
                    if (!result.sessions.length) {
                        await interaction.editReply({ content: "No assessments on this page. Use `/assessment start` or choose another page." });
                        return;
                    }
                    const rows = result.sessions.map(session => {
                        const score = session.answeredCount
                            ? `${Math.round(session.pointsEarned * 10 / session.answeredCount)}%`
                            : "Not scored";
                        return `**${safeLabel(session.topic)}** · ${session.mode} · ${session.status}\n${session.answeredCount}/${session.questionCount} answered · ${score} · <t:${Math.floor(session.createdAt.getTime() / 1000)}:d>`;
                    });
                    const embed = new EmbedBuilder().setColor(0x5865F2)
                        .setTitle("Assessment history")
                        .setDescription(rows.join("\n\n"))
                        .setFooter({ text: `Page ${page}/${result.pages} · ${result.total} assessments` });
                    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
                    return;
                }

                case "insights": {
                    const result = await assessmentInsightsService.insights(discordId);
                    if (!result.topics.length) {
                        await interaction.editReply({ content: "Complete an assessment using `/assessment start` to unlock proficiency insights." });
                        return;
                    }
                    const focus = result.gaps[0] ?? result.earlySignals[0];
                    const embed = new EmbedBuilder().setColor(0x5865F2)
                        .setTitle("Your assessment insights")
                        .setDescription(`Based on ${result.sampleSize} recent answered questions from completed assessments (up to 500). Scores reflect assessment performance, not certified skill levels.`)
                        .addFields(
                            { name: "Topic proficiency", value: insightLines(result.topics) },
                            { name: "Skill gaps (3+ answers)", value: insightLines(result.gaps) },
                            { name: "Early signals (fewer than 3)", value: insightLines(result.earlySignals) },
                            { name: "Strengths", value: insightLines(result.strengths) },
                            { name: "Recommended next step", value: focus
                                ? `Review **${safeLabel(focus.name)}** with \`/ask\`, then try a fresh assessment on that topic.`
                                : "Keep practicing with a new topic or a harder assessment." }
                        );
                    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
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
