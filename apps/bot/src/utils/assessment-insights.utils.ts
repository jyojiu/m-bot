export interface AssessmentEvidence {
  topic: string;
  concept: string;
  score: number | null;
  isCorrect: boolean | null;
}

export interface ProficiencyInsight {
  name: string;
  answers: number;
  percentage: number;
  level: "Insufficient evidence" | "Developing" | "Intermediate" | "Proficient" | "Strong";
}

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function levelFor(answers: number, percentage: number): ProficiencyInsight["level"] {
  // Avoid labeling a skill from one question; percentages are evidence, not certification.
  if (answers < 3) return "Insufficient evidence";
  if (percentage < 50) return "Developing";
  if (percentage < 70) return "Intermediate";
  if (percentage < 85) return "Proficient";
  return "Strong";
}

function summarize(entries: AssessmentEvidence[], nameFor: (entry: AssessmentEvidence) => string) {
  const groups = new Map<string, { name: string; points: number; answers: number }>();
  for (const entry of entries) {
    // MCQ answers from older records may only have isCorrect; descriptive answers use 0–10.
    const score = entry.score ?? (entry.isCorrect === null ? null : entry.isCorrect ? 10 : 0);
    if (score === null || !Number.isFinite(score) || score < 0 || score > 10) continue;
    const name = nameFor(entry).trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = normalize(name);
    const group = groups.get(key) ?? { name, points: 0, answers: 0 };
    group.points += score;
    group.answers += 1;
    groups.set(key, group);
  }
  return [...groups.values()].map(({ name, points, answers }): ProficiencyInsight => {
    const percentage = Math.round(points * 10 / answers);
    return { name, answers, percentage, level: levelFor(answers, percentage) };
  }).sort((a, b) => a.percentage - b.percentage || b.answers - a.answers || a.name.localeCompare(b.name));
}

export function buildAssessmentInsights(entries: AssessmentEvidence[]) {
  const topics = summarize(entries, entry => entry.topic);
  // Keep identically named concepts in different topics separate.
  const concepts = summarize(entries, entry => entry.concept.trim() ? `${entry.topic} / ${entry.concept}` : "");
  return {
    topics,
    gaps: concepts.filter(item => item.percentage < 70 && item.answers >= 3),
    earlySignals: concepts.filter(item => item.percentage < 70 && item.answers < 3),
    strengths: concepts.filter(item => item.percentage >= 85 && item.answers >= 3).reverse()
  };
}
