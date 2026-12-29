// Profile and skills adapters use D1 only. No Discord.js or Prisma runtime.
const levels = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"];
const levelChoices = levels.map(value => ({ name: value[0] + value.slice(1).toLowerCase(), value }));
const textOption = (name, description, max_length) => ({ name, description, type: 3, min_length: 1, max_length });
const levelOption = { name: "level", description: "Your experience level", type: 3, choices: levelChoices };
const profileOptions = [
  levelOption,
  textOption("languages", "Programming languages, comma separated", 120),
  textOption("interests", "Technical interests, comma separated", 120),
  textOption("goals", "Learning goals, comma separated", 160),
  { name: "minutes", description: "Daily learning commitment in minutes", type: 4, min_value: 5, max_value: 480 },
  { name: "years", description: "Years of experience (optional)", type: 10, min_value: 0, max_value: 80 },
  textOption("timezone", "IANA timezone, e.g. Asia/Kolkata", 64)
];
export const profileCommands = [
  { name: "edge-start", description: "Start or resume developer onboarding", options: profileOptions },
  { name: "edge-profile", description: "View your private developer profile" },
  { name: "edge-settings", description: "Update any of your developer preferences", options: profileOptions },
  { name: "edge-skill", description: "Track your technical skills", options: [
    { name: "action", description: "List, add, update or remove a skill", type: 3, required: true, choices: [
      { name: "List", value: "list" }, { name: "Add or update", value: "set" }, { name: "Remove", value: "remove" }
    ] },
    textOption("name", "Skill name, e.g. Java, SQL, System Design", 40),
    levelOption
  ] }
];
const option = (interaction, name) => interaction.data.options?.find(o => o.name === name)?.value;
const order = id => id.padStart(20, "0");
const fields = ["experience_level", "languages", "interests", "goals", "daily_minutes"];
const labels = ["level", "languages", "interests", "goals", "minutes"];
function parseText(value, max) {
  if (value === undefined) return null;
  if (typeof value !== "string" || value.length > max) throw new Error("Invalid text");
  const parsed = [...new Set(value.split(",").map(x => x.trim()).filter(Boolean))].join(", ");
  if (!parsed || parsed.length > max || /[\u0000-\u001f\u007f]/.test(parsed)) throw new Error("Invalid text");
  return parsed;
}
function profileValues(interaction) {
  const level = option(interaction, "level") ?? null;
  const minutes = option(interaction, "minutes") ?? null;
  const years = option(interaction, "years") ?? null;
  const timezone = option(interaction, "timezone") ?? null;
  if (level !== null && !levels.includes(level)) throw new Error("Invalid level");
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 5 || minutes > 480)) throw new Error("Invalid minutes");
  if (years !== null && (typeof years !== "number" || !Number.isFinite(years) || years < 0 || years > 80)) throw new Error("Invalid years");
  if (timezone !== null) {
    if (typeof timezone !== "string" || timezone.length > 64 || !/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(timezone)) throw new Error("Invalid timezone");
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  }
  return [level, parseText(option(interaction, "languages"), 120), parseText(option(interaction, "interests"), 120),
    parseText(option(interaction, "goals"), 160), minutes, years, timezone];
}
export const getProfile = (db, user) => db.prepare("SELECT * FROM developer_profiles WHERE user_id = ?").bind(user).first();
function summary(row) {
  if (!row) return "You haven't registered yet. Use /edge-start.";
  const missing = fields.flatMap((key, i) => row[key] == null ? [labels[i]] : []);
  return [
    "TARS — Developer Profile",
    missing.length ? "Onboarding incomplete. Use /edge-start with: " + missing.join(", ") : "Onboarding complete.",
    "Experience: " + (row.experience_level ?? "Not set"),
    "Years: " + (row.years_of_experience ?? "Not set"),
    "Languages: " + (row.languages ?? "Not set"),
    "Interests: " + (row.interests ?? "Not set"),
    "Goals: " + (row.goals ?? "Not set"),
    "Daily commitment: " + (row.daily_minutes == null ? "Not set" : row.daily_minutes + " minutes"),
    "Timezone: " + row.timezone,
    "Use /edge-settings to change preferences."
  ].join("\n");
}
async function saveProfile(db, user, interaction, now, values) {
  // SQL COALESCE preserves previously completed steps. The interaction order
  // prevents delayed/replayed writes from reverting a newer user edit.
  await db.prepare(`INSERT INTO developer_profiles
    (user_id, experience_level, languages, interests, goals, daily_minutes, years_of_experience, timezone, created_at, updated_at, last_interaction)
    VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, 'UTC'), ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
    experience_level = COALESCE(excluded.experience_level, developer_profiles.experience_level),
    languages = COALESCE(excluded.languages, developer_profiles.languages),
    interests = COALESCE(excluded.interests, developer_profiles.interests),
    goals = COALESCE(excluded.goals, developer_profiles.goals),
    daily_minutes = COALESCE(excluded.daily_minutes, developer_profiles.daily_minutes),
    years_of_experience = COALESCE(excluded.years_of_experience, developer_profiles.years_of_experience),
    timezone = COALESCE(?, developer_profiles.timezone),
    updated_at = excluded.updated_at, last_interaction = excluded.last_interaction
    WHERE excluded.last_interaction > developer_profiles.last_interaction`)
    .bind(user, ...values, now, now, order(interaction.id), values[6]).run();
  return getProfile(db, user);
}
async function skills(db, user, interaction) {
  if (!await getProfile(db, user)) return "Use /edge-start before tracking skills.";
  const action = option(interaction, "action");
  if (action === "list") {
    const { results } = await db.prepare("SELECT name, level FROM developer_skills WHERE user_id = ? AND active = 1 ORDER BY skill_key LIMIT 20").bind(user).all();
    return results.length ? "Your technical skills:\n" + results.map(r => "- " + r.name + ": " + r.level).join("\n") : "No skills tracked. Use /edge-skill action:Add or update.";
  }
  const name = option(interaction, "name");
  if (typeof name !== "string" || !name.trim() || name.length > 40 || /[\u0000-\u001f\u007f]/.test(name)) return "Enter a skill name of 1–40 characters.";
  const normal = name.trim().replace(/\s+/g, " ");
  const key = normal.toLowerCase();
  const id = order(interaction.id);
  if (action === "remove") {
    // Tombstones prevent delayed older interactions from resurrecting removed skills.
    const result = await db.prepare(`INSERT INTO developer_skills(user_id, skill_key, name, level, active, last_interaction)
      SELECT ?, ?, ?, 'BEGINNER', 0, ? WHERE
      EXISTS(SELECT 1 FROM developer_skills WHERE user_id = ? AND skill_key = ?)
      OR (SELECT COUNT(*) FROM developer_skills WHERE user_id = ?) < 100
      ON CONFLICT(user_id, skill_key) DO UPDATE SET active = 0, last_interaction = excluded.last_interaction
      WHERE excluded.last_interaction > developer_skills.last_interaction`)
      .bind(user, key, normal, id, user, key, user).run();
    return result.meta.changes ? "Skill removed (or was not tracked)." : "Skill limit reached or request already processed.";
  }
  const level = option(interaction, "level");
  if (action !== "set" || !levels.includes(level)) return "Choose a valid action and experience level.";
  const result = await db.prepare(`INSERT INTO developer_skills(user_id, skill_key, name, level, active, last_interaction)
    SELECT ?, ?, ?, ?, 1, ? WHERE
    ((SELECT COUNT(*) FROM developer_skills WHERE user_id = ?) < 100
      OR EXISTS(SELECT 1 FROM developer_skills WHERE user_id = ? AND skill_key = ?))
    AND ((SELECT COUNT(*) FROM developer_skills WHERE user_id = ? AND active = 1) < 20
      OR EXISTS(SELECT 1 FROM developer_skills WHERE user_id = ? AND skill_key = ? AND active = 1))
    ON CONFLICT(user_id, skill_key) DO UPDATE SET name = excluded.name, level = excluded.level, active = 1, last_interaction = excluded.last_interaction
    WHERE excluded.last_interaction > developer_skills.last_interaction`)
    .bind(user, key, normal, level, id, user, user, key, user, user, key).run();
  return result.meta.changes ? "Skill saved: " + normal + " (" + level + ")." : "Skill limit reached or request already processed.";
}
export async function dispatchProfile(interaction, env, user, now) {
  switch (interaction.data.name) {
    case "edge-profile": return summary(await getProfile(env.DB, user));
    case "edge-start":
    case "edge-settings": {
      let values;
      try { values = profileValues(interaction); } catch { return "Invalid preference. Check the command options and use a valid IANA timezone."; }
      const existing = await getProfile(env.DB, user);
      if (interaction.data.name === "edge-settings" && !existing) return "Use /edge-start first.";
      if (existing && values.every(v => v === null)) return summary(existing);
      return summary(await saveProfile(env.DB, user, interaction, now, values));
    }
    case "edge-skill": return skills(env.DB, user, interaction);
  }
}
