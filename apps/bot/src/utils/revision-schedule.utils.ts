export type RevisionGrade = "again" | "hard" | "good";
const intervals = [1, 3, 7, 14, 30, 60] as const;

/** A transparent fixed-interval schedule, not a claim of optimal retention. */
export function nextRevision(stage: number, grade: RevisionGrade, now = new Date()) {
  if (!Number.isInteger(stage) || stage < 0 || stage >= intervals.length) throw new Error("Invalid card stage.");
  if (grade === "again") return { stage: 0, dueAt: new Date(now.getTime() + 10 * 60000) };
  if (grade === "hard") return { stage: Math.max(0, stage - 1), dueAt: new Date(now.getTime() + 86400000) };
  if (grade !== "good") throw new Error("Invalid revision grade.");
  return { stage: Math.min(stage + 1, intervals.length - 1), dueAt: new Date(now.getTime() + intervals[stage]! * 86400000) };
}
