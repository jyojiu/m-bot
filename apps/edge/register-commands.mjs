import { existsSync } from "node:fs";
import { registerCommands } from "./src/registration.mjs";

// Run locally from this directory; never in the Worker. Private values stay local.
if (existsSync(".dev.vars")) process.loadEnvFile(".dev.vars");
registerCommands(process.env).catch(error => {
  console.error(error instanceof Error ? error.message : "Command registration failed.");
  process.exitCode = 1;
});
