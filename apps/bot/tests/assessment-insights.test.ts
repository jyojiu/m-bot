import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAssessmentInsights } from "../src/utils/assessment-insights.utils.ts";

test("normalizes names and combines MCQ and descriptive scores on the same scale", () => {
  const result = buildAssessmentInsights([
    { topic: " SQL ", concept: " Joins ", score: null, isCorrect: true },
    { topic: "sql", concept: "joins", score: 4, isCorrect: null },
    { topic: "SQL", concept: "JOINS", score: 0, isCorrect: false }
  ]);
  assert.equal(result.topics.length, 1);
  assert.equal(result.topics[0]?.percentage, 47);
  assert.equal(result.gaps[0]?.answers, 3);
});

test("small samples are early signals, and invalid or unscored entries are excluded", () => {
  const result = buildAssessmentInsights([
    { topic: "Java", concept: "Arrays", score: 0, isCorrect: null },
    { topic: "Java", concept: "Arrays", score: null, isCorrect: null },
    { topic: "Java", concept: "Arrays", score: 11, isCorrect: null }
  ]);
  assert.equal(result.gaps.length, 0);
  assert.equal(result.earlySignals[0]?.answers, 1);
  assert.equal(result.topics[0]?.level, "Insufficient evidence");
});

test("concepts with the same name in different topics are not merged", () => {
  const result = buildAssessmentInsights([
    ...Array.from({ length: 3 }, () => ({ topic: "Java", concept: "Types", score: 10, isCorrect: null })),
    ...Array.from({ length: 3 }, () => ({ topic: "SQL", concept: "Types", score: 2, isCorrect: null }))
  ]);
  assert.equal(result.strengths[0]?.name, "Java / Types");
  assert.equal(result.gaps[0]?.name, "SQL / Types");
});

test("no evidence returns empty insights", () => {
  assert.deepEqual(buildAssessmentInsights([]), { topics: [], gaps: [], earlySignals: [], strengths: [] });
});
