import test from "node:test";
import assert from "node:assert/strict";
import { registerCommands } from "../src/registration.mjs";
const env = {
  DISCORD_APPLICATION_ID: "123456789012345678",
  DISCORD_BOT_TOKEN: "fake-token-for-tests",
  TEST_GUILD_ID: "123456789012345679",
  CONFIRM_DEDICATED_TEST_APP: "YES"
};
const commandList = [{ name: "edge-ping" }, { name: "edge-status" }];
const deps = (responses) => {
  const waits = [], logs = [], names = [];
  let requests = 0;
  return { waits, logs, names, get requests() { return requests; }, commandList,
    sleep: async ms => waits.push(ms), log: s => logs.push(s),
    request: async (url, init) => {
      requests++;
      if (url.endsWith("/@me")) return Response.json({ id: env.DISCORD_APPLICATION_ID });
      names.push(JSON.parse(init.body).name);
      assert.ok(responses.length, "Unexpected extra request");
      return responses.shift();
    }
  };
};
test("honors successful exhausted bucket and retries the same command on 429", async () => {
  const d = deps([
    Response.json({}, { headers: { "X-RateLimit-Remaining": "0", "X-RateLimit-Reset-After": "0.5" } }),
    Response.json({ retry_after: 1.25 }, { status: 429, headers: { "Retry-After": "1" } }),
    Response.json({})
  ]);
  await registerCommands(env, d);
  assert.deepEqual(d.waits, [750, 1500]);
  assert.deepEqual(d.names, ["edge-ping", "edge-status", "edge-status"]);
  assert.equal(d.logs.filter(l => l.startsWith("Registered")).length, 2);
});
test("does not retry forbidden requests and exposes only numeric error code", async () => {
  const d = deps([Response.json({ code: 50001, message: "sensitive fake detail" }, { status: 403 })]);
  await assert.rejects(() => registerCommands(env, d), /HTTP 403, Discord code 50001/);
  assert.equal(d.names.length, 1);
  assert.equal(d.waits.length, 0);
  assert.ok(!d.logs.join(" ").includes("sensitive fake detail"));
});
test("stops when rate limit requires a long wait, or a delay is absent", async () => {
  for (const body of [{ retry_after: 300 }, {}]) {
    const d = deps([Response.json(body, { status: 429 })]);
    await assert.rejects(() => registerCommands(env, d), /rate limit/i);
    assert.equal(d.names.length, 1);
    assert.equal(d.waits.length, 0);
  }
});
test("bounded retries respect each supplied delay", async () => {
  const d = deps(Array.from({ length: 4 }, () => Response.json({ retry_after: 1 }, { status: 429 })));
  await assert.rejects(() => registerCommands(env, d), /still rate limiting/);
  assert.deepEqual(d.waits, [1250, 1250, 1250]);
  assert.equal(d.names.length, 4);
});
