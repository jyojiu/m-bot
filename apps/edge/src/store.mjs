// The application-level budget is separate from provider quotas. Keep a safe
// default and a bounded administrator-configurable limit for staging.
export function aiDailyLimit(env) {
  const raw=env.AI_DAILY_LIMIT;
  if(typeof raw!=="string" || !/^\d{1,2}$/.test(raw)) return 5;
  const limit=Number(raw);
  return limit>=1 && limit<=50 ? limit : 5;
}
const dayFor=now=>new Date(now).toISOString().slice(0,10);
export async function aiUsage(db,user,now,limit) {
  const row=await db.prepare("SELECT COUNT(*) AS used FROM edge_ai_requests WHERE user_id=? AND day=?").bind(user,dayFor(now)).first();
  const reset=Date.parse(dayFor(now)+"T00:00:00Z")+86_400_000;
  return {used:row.used,limit,remaining:Math.max(0,limit-row.used),reset};
}
export async function reserveAiRequest(db,id,user,now,limit=5) {
  // One atomic statement both deduplicates and checks the configured limit.
  const day=dayFor(now);
  const result=await db.prepare(`INSERT OR IGNORE INTO edge_ai_requests(id,user_id,day)
    SELECT ?,?,? WHERE (SELECT COUNT(*) FROM edge_ai_requests WHERE user_id=? AND day=?) < ?`)
    .bind(id,user,day,user,day,limit).run();
  if(result.meta.changes===1)return {ok:true};
  const duplicate=await db.prepare("SELECT id FROM edge_ai_requests WHERE id=? AND user_id=?").bind(id,user).first();
  if(duplicate)return {ok:false,error:"This interaction was already processed. Run the command again if needed."};
  const usage=await aiUsage(db,user,now,limit);
  return {ok:false,error:`Daily AI limit reached (${usage.used}/${usage.limit}). Resets <t:${Math.floor(usage.reset/1000)}:R>. Check /edge-status.`};
}

export async function setReminder(db, id, user, minutes, now) {
  const due = now + minutes * 60_000;
  const result = await db.prepare(`INSERT OR IGNORE INTO edge_reminders (id, user_id, due_at, updated_at, status)
    VALUES (?, ?, ?, ?, 'pending')`).bind(id, user, due, now).run();
  return result.meta.changes === 1 ? due : null;
}
export async function getReminder(db, user) {
  return db.prepare("SELECT status, due_at FROM edge_reminders WHERE user_id = ? ORDER BY updated_at DESC, id DESC LIMIT 1")
    .bind(user).first();
}
export async function cancelReminder(db, id, user, now) {
  // A replay must not cancel a new reminder after the original action succeeded.
  const receipt = await db.prepare("INSERT OR IGNORE INTO edge_cancel_requests(id) VALUES (?)").bind(id).run();
  if (receipt.meta.changes !== 1) return false;
  const result = await db.prepare("UPDATE edge_reminders SET status = 'cancelled', updated_at = ? WHERE user_id = ? AND status = 'pending'")
    .bind(now, user).run();
  return result.meta.changes > 0;
}

export async function schedulerTick(db, user, send, now) {
  await db.prepare("INSERT INTO edge_scheduler (id, last_tick) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET last_tick = MAX(last_tick, excluded.last_tick)").bind(now).run();
  // A killed invocation may leave an ambiguous send. Mark it failed, never blindly retry.
  await db.prepare("UPDATE edge_reminders SET status = 'failed', updated_at = ? WHERE user_id = ? AND status = 'sending' AND updated_at < ?")
    .bind(now, user, now - 15 * 60_000).run();
  const reminder = await db.prepare("SELECT id FROM edge_reminders WHERE user_id = ? AND status = 'pending' AND due_at <= ? ORDER BY due_at LIMIT 1")
    .bind(user, now).first();
  if (!reminder) return;
  const claim = await db.prepare("UPDATE edge_reminders SET status = 'sending', updated_at = ? WHERE id = ? AND user_id = ? AND status = 'pending'")
    .bind(now, reminder.id, user).run();
  if (claim.meta.changes !== 1) return;
  let status = "sent";
  try { await send(user); } catch { status = "failed"; }
  await db.prepare("UPDATE edge_reminders SET status = ?, updated_at = ? WHERE id = ? AND user_id = ? AND status = 'sending'")
    .bind(status, Date.now(), reminder.id, user).run();
}
