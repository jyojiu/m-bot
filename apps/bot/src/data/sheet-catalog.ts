import { HANDBOOK_75 } from "./handbook75.js";
// Link to the maintained source, not a copied or scraped third-party problem collection.
export const SHEET_CATALOG = [
  { id: "striver-a2z", title: "Striver A2Z DSA Sheet", url: "https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet" },
  { id: "striver-sde", title: "Striver SDE Sheet", url: "https://takeuforward.org/interviews/strivers-sde-sheet-top-coding-interview-problems/" },
  { id: "neetcode150", title: "NeetCode 150", url: "https://neetcode.io/practice/practice/neetcode150" },
  { id: "leetcode75", title: "LeetCode 75", url: "https://leetcode.com/studyplan/leetcode-75/" },
  { id: "leetcode150", title: "LeetCode Top Interview 150", url: "https://leetcode.com/studyplan/top-interview-150/" },
  { id: "cses", title: "CSES Problem Set", url: "https://cses.fi/problemset/" },
  { id: "handbook75", title: "Interview Handbook 75 (preloaded)", url: "https://www.techinterviewhandbook.org/grind75/" },
  { id: "grind75", title: "Grind 75 customizable plan", url: "https://www.techinterviewhandbook.org/grind75/" },
  { id: "atcoder-dp", title: "AtCoder Educational DP (preloaded)", url: "https://atcoder.jp/contests/dp/tasks" },
  { id: "blind75", title: "Blind 75", url: "https://leetcode.com/list/xi4ci4ig/" },
  { id: "codeforces", title: "Codeforces Problemset", url: "https://codeforces.com/problemset" }
] as const;

// An original starter collection selected for TARS, not a reproduction of a third-party sheet.
export const STARTER_PROBLEMS = [
  "https://leetcode.com/problems/two-sum/",
  "https://leetcode.com/problems/valid-parentheses/",
  "https://leetcode.com/problems/binary-search/",
  "https://leetcode.com/problems/maximum-subarray/",
  "https://leetcode.com/problems/reverse-linked-list/",
  "https://leetcode.com/problems/flood-fill/",
  "https://leetcode.com/problems/climbing-stairs/",
  "https://codeforces.com/problemset/problem/4/A",
  "https://cses.fi/problemset/task/1068"
];

export function preloadedProblems(id: string): readonly string[] {
  if (id === "tars-starter") return STARTER_PROBLEMS;
  if (id === "handbook75") return HANDBOOK_75;
  if (id === "atcoder-dp") return [..."abcdefghijklmnopqrstuvwxyz"].map(letter=>`https://atcoder.jp/contests/dp/tasks/dp_${letter}`);
  return [];
}
