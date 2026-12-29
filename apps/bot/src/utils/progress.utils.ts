const DAY_MS = 86400000;
export const ACTIVITY_LOOKBACK_DAYS = 366;

/** Convert a timestamp to a calendar day in the learner's timezone, independent of DST. */
function calendarDay(date: Date, format: Intl.DateTimeFormat) {
  const parts = format.formatToParts(date);
  const get = (type: string) => Number(parts.find(part => part.type === type)?.value);
  return Math.floor(Date.UTC(get("year"), get("month") - 1, get("day")) / DAY_MS);
}

export function calculateStreak(dates: Date[], timezone: string, now = new Date()) {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" });
  } catch {
    formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit" });
  }
  const today = calendarDay(now, formatter);
  const days = new Set(dates.filter(date => Number.isFinite(date.getTime()) && date <= now)
    .map(date => calendarDay(date, formatter)).filter(day => day >= today - ACTIVITY_LOOKBACK_DAYS && day <= today));
  // An unfinished current day does not break yesterday's streak.
  let cursor = days.has(today) ? today : today - 1;
  let streak = 0;
  while (days.has(cursor) && streak < ACTIVITY_LOOKBACK_DAYS) { streak++; cursor--; }
  return { streak, todayActive: days.has(today) };
}

export function calculateXP(completedAssessments: number, completedMilestones: number, reviewedExercises: number) {
  // Derived XP is idempotent: retries and repeated reviews cannot grant additional points.
  const xp = completedAssessments * 20 + completedMilestones * 10 + reviewedExercises * 10;
  return { xp, level: 1 + Math.floor(xp / 100), nextLevelIn: 100 - xp % 100 };
}
