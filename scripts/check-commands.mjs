import assert from "node:assert/strict";
import * as commands from "../apps/bot/dist/commands/index.js";

// Serialize every command exactly as deployment does, without authenticating with Discord.
const definitions = Object.values(commands).map(command => command.data.toJSON());
const names = definitions.map(definition => definition.name);
assert.equal(new Set(names).size, names.length, "Duplicate Discord slash commands");
for (const name of ["ai", "ask", "assessment", "roadmap", "practice", "progress", "notes", "revision", "dev", "reminder", "sheet", "solve", "platform", "badges", "community", "interview"]) {
  assert.ok(names.includes(name), `Missing command: ${name}`);
}
console.log(`Validated ${definitions.length} Discord slash-command definitions.`);
