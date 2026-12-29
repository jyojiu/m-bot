function text(value: unknown, limit: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > limit) {
    throw new Error("Invalid exercise text.");
  }
  return value.trim();
}

/** Validate untrusted provider output before storing or displaying it. */
export function parsePracticeExercise(content: string) {
  const parsed: unknown = JSON.parse(content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
  if (!parsed || typeof parsed !== "object" ||
      !("title" in parsed) || !("prompt" in parsed) || !("examples" in parsed) ||
      !("hints" in parsed) || !Array.isArray(parsed.hints) || parsed.hints.length !== 3) {
    throw new Error("Invalid exercise format.");
  }
  return {
    title: text(parsed.title, 100),
    prompt: text(parsed.prompt, 2000),
    examples: text(parsed.examples, 1000),
    hints: parsed.hints.map((hint: unknown) => text(hint, 500))
  };
}
