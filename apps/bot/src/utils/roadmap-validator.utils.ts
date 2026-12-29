export interface RoadmapTaskInput {
  position: number;
  title: string;
  description: string;
}

function boundedString(value: unknown, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new Error("Invalid roadmap text.");
  }
  return value.trim();
}

/** Model output is untrusted: accept only the expected number of bounded milestone objects. */
export function parseRoadmapTasks(content: string, weeks: number): RoadmapTaskInput[] {
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 8) throw new Error("Invalid roadmap duration.");
  const jsonText = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const parsed: unknown = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== "object" || !("tasks" in parsed) ||
      !Array.isArray(parsed.tasks) || parsed.tasks.length !== weeks) {
    throw new Error("Invalid roadmap task count.");
  }
  return parsed.tasks.map((task: unknown, index) => {
    if (!task || typeof task !== "object" || !("title" in task) || !("description" in task)) {
      throw new Error("Invalid roadmap task.");
    }
    // Task positions are assigned locally rather than trusting the model.
    return { position: index + 1, title: boundedString(task.title, 80), description: boundedString(task.description, 300) };
  });
}
