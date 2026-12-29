import { Queue, Worker } from "bullmq";
import { getPrisma } from "@m-bot/database";
import type { Client } from "discord.js";
import { localTime } from "../utils/reminder-time.utils.js";

const QUEUE = "tars-reminders";

export async function dispatchReminders(client: Client, now = new Date()) {
  const prisma = getPrisma();
  let cursor: string | undefined;
  // Pagination keeps memory bounded; each user/day is claimed in PostgreSQL before any DM.
  for (;;) {
    const batch = await prisma.reminderPreference.findMany({
      where: { enabled: true, user: { isActive: true }, ...(cursor ? { userId: { gt: cursor } } : {}) },
      orderBy: { userId: "asc" }, take: 100,
      include: { user: { select: { discordId: true } } }
    });
    if (!batch.length) break;
    for (const preference of batch) {
      let local;
      try { local = localTime(now, preference.timezone); } catch { continue; }
      if (local.hour !== preference.hour) continue;
      const dueCount = preference.revision ? await prisma.revisionCard.count({
        where: { userId: preference.userId, dueAt: { lte: now } }
      }) : 0;
      if (!preference.learning && !dueCount) continue;
      // Recheck the setting before claim, so stale queue jobs do not send opt-out reminders.
      const current = await prisma.reminderPreference.findUnique({ where: { userId: preference.userId } });
      if (!current?.enabled || current.hour !== preference.hour || current.timezone !== preference.timezone ||
          current.learning !== preference.learning || current.revision !== preference.revision) continue;
      const claimed = await prisma.reminderDelivery.createMany({
        data: [{ userId: preference.userId, localDay: local.day }], skipDuplicates: true
      });
      if (!claimed.count) continue;
      let status = "SENT";
      try {
        const user = await client.users.fetch(preference.user.discordId);
        const lines = ["**TARS — daily learning reminder**"];
        if (preference.learning) lines.push("Ready to learn? Try `/roadmap view`, `/assessment start` or `/practice start`.");
        if (dueCount) lines.push(`You have ${dueCount} flashcards due. Use \`/revision due\`.`);
        lines.push("Manage reminders with `/reminder disable`.");
        await user.send({ content: lines.join("\n"), allowedMentions: { parse: [] } });
      } catch {
        status = "FAILED";
        // Discord DMs may be disabled. No automatic resend after an ambiguous delivery.
      }
      await prisma.reminderDelivery.update({
        where: { userId_localDay: { userId: preference.userId, localDay: local.day } }, data: { status }
      });
    }
    cursor = batch.at(-1)!.userId;
  }
}

export async function startReminderWorker(client: Client) {
  const value = process.env.REDIS_URL;
  if (!value) { console.info("[Reminders] REDIS_URL not configured; background reminders disabled."); return; }
  // Aiven labels its TLS Redis-compatible URL valkeys://.
  const url = new URL(value.replace(/^valkeys:\/\//, "rediss://"));
  if (!["redis:", "rediss:"].includes(url.protocol)) throw new Error("Invalid REDIS_URL protocol.");
  const connection = {
    host: url.hostname, port: Number(url.port || 6379),
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: Number(url.pathname.slice(1) || 0),
    ...(url.protocol === "rediss:" ? { tls: { servername: url.hostname } } : {}),
    maxRetriesPerRequest: null
  };
  const queue = new Queue(QUEUE, { connection });
  const worker = new Worker(QUEUE, async () => { await dispatchReminders(client); }, { connection, concurrency: 1 });
  worker.on("error", () => console.warn("[Reminders] Worker connection error."));
  queue.on("error", () => console.warn("[Reminders] Queue connection error."));
  const shutdown = async () => { await worker.close(); await queue.close(); };
  // A single shared scheduler ID means multiple bot instances do not create duplicate schedules.
  try {
    await queue.upsertJobScheduler("daily-reminder-sweep", { every: 5 * 60_000 }, {
      name: "sweep", data: {}, opts: { attempts: 3, backoff: { type: "exponential", delay: 10_000 }, removeOnComplete: 50, removeOnFail: 50 }
    });
  } catch (error) { await shutdown(); throw error; }
  console.info("[Reminders] Worker and daily scheduler ready.");
  return shutdown;
}
