import { communityCommand } from "./community.mjs";
import { platformCommand, solveCommand } from "./platforms.mjs";
import { progressionCommand } from "./progression.mjs";
import { sheetCommand } from "./sheets.mjs";
import { revisionCommands } from "./revision.mjs";
import { dailyCommand } from "./daily.mjs";
import { learningCommands } from "./learning.mjs";
import { aiCommand } from "./ai.mjs";
import { profileCommands } from "./profile.mjs";
// Guild-scoped commands for the dedicated test application only.
export const commands = [
  {name:"edge-home",description:"Open your private TARS interactive dashboard"},
  ...profileCommands,
  aiCommand,
  ...learningCommands,
  ...revisionCommands,
  dailyCommand,
  sheetCommand,
  platformCommand,
  solveCommand,
  progressionCommand,
  communityCommand,
  { name: "edge-ping", description: "Verify the TARS serverless endpoint" },
  { name: "edge-status", description: "Check experimental storage and scheduler status" },
  { name: "edge-ask", description: "Ask the software mentor (shared configurable daily AI quota)", options: [
    { name: "question", description: "A coding or software engineering question", type: 3, required: true, min_length: 1, max_length: 500 }
  ] },
  { name: "edge-reminder", description: "Test a one-time scheduled Discord reminder", options: [
    { name: "action", description: "Schedule, inspect or cancel a test reminder", type: 3, required: true,
      choices: [{ name: "Schedule", value: "set" }, { name: "Status", value: "status" }, { name: "Cancel", value: "cancel" }] },
    { name: "minutes", description: "Delay in minutes (default 2)", type: 4, min_value: 1, max_value: 30 }
  ] }
];
