export async function reserveAiRequest(db, id, user, now) {
  // A single atomic write deduplicates retries and enforces the daily quota.
  const day = new Date(now).toISOString().slice(0, 10);
  const result = await db.prepare(`INSERT OR IGNORE INTO edge_ai_requests (id, user_id, day)
    SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM edge_ai_requests WHERE user_id = ? AND day = ?) < 5`)
    .bind(id, user, day, user, day).run();
  return result.meta.changes === 1;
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
