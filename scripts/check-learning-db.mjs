import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getPrisma } from "../packages/database/dist/index.js";
import { codingTracker } from "../apps/bot/dist/services/coding-tracker.service.js";
import { communityService } from "../apps/bot/dist/services/community.service.js";
import { studyService } from "../apps/bot/dist/services/study.service.js";

// This test is intentionally restricted to the disposable CI database.
if (process.env.TARS_CI_INTEGRATION !== "1") throw new Error("Run only against the isolated CI database.");
const p = getPrisma();
const discordId = `ci-${randomUUID()}`, guildId = `ci-${randomUUID()}`;
const user = await p.user.create({ data: { discordId, username: "CI learner", profile: { create: { onboardingCompleted: true } } } });
try {
  const sheet = await codingTracker.follow(discordId, "handbook75");
  const first = await codingTracker.view(discordId, sheet.id, 1);
  assert.equal(first.sheet._count.problems, 75);
  assert.equal(first.items[0].position, 1);
  assert.equal(await codingTracker.log(discordId, first.items[0].url), true);
  assert.equal(await codingTracker.log(discordId, first.items[0].url), false);
  assert.equal((await codingTracker.view(discordId, sheet.id, 1)).completed, 1);
  assert.equal((await codingTracker.points(discordId)).points, 5);

  await communityService.join(discordId, guildId);
  const competition = await communityService.create(guildId, "CI contest", 1);
  await communityService.enter(discordId, guildId, competition.id);
  assert.equal(await codingTracker.log(discordId, first.items[1].url), true);
  const ranking = await communityService.ranking(guildId, competition.id);
  assert.equal(Number(ranking.results[0].reported), 1);
  assert.equal(Number((await communityService.ranking(guildId)).results[0].reported), 2);
  await communityService.leave(discordId, guildId);
  assert.equal((await communityService.ranking(guildId)).results.length, 0);

  const card = await studyService.addCard(discordId, "Arrays", "Question", "Answer");
  assert.ok(await studyService.grade(discordId, card.id, "good"));
  assert.equal(await studyService.grade(discordId, card.id, "good"), null);
  assert.equal((await studyService.analytics(discordId)).grades[0].count, 1);

  const claim = { userId: user.id, localDay: "2026-12-29" };
  assert.equal((await p.reminderDelivery.createMany({data:[claim],skipDuplicates:true})).count, 1);
  assert.equal((await p.reminderDelivery.createMany({data:[claim],skipDuplicates:true})).count, 0);

  console.log("Database integration: sheet completion, duplicate points, challenge scope, revision and reminder claims passed.");
} finally {
  await p.communityChallenge.deleteMany({where:{guildId}});
  await p.user.delete({where:{id:user.id}});
  await p.$disconnect();
}
