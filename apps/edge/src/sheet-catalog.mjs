import {HANDBOOK_75} from "./handbook75.mjs";
// Reuse the original project's link-only source catalog. Do not scrape third-party sheets.
export const catalog=[
  {id:"tars-starter",title:"TARS Foundations",description:"Original starter selection across common fundamentals.",type:"preloaded"},
  {id:"striver-a2z",title:"Striver A2Z DSA Sheet",url:"https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet",description:"Structured DSA learning path.",type:"source"},
  {id:"striver-sde",title:"Striver SDE Sheet",url:"https://takeuforward.org/interviews/strivers-sde-sheet-top-coding-interview-problems/",description:"Interview-focused problem practice.",type:"source"},
  {id:"neetcode150",title:"NeetCode 150",url:"https://neetcode.io/practice/practice/neetcode150",description:"Organized interview patterns.",type:"source"},
  {id:"blind75",title:"Blind 75",url:"https://leetcode.com/list/xi4ci4ig/",description:"Interview problem collection.",type:"source"},
  {id:"leetcode75",title:"LeetCode 75",url:"https://leetcode.com/studyplan/leetcode-75/",description:"Official LeetCode study plan.",type:"source"},
  {id:"leetcode150",title:"LeetCode Top Interview 150",url:"https://leetcode.com/studyplan/top-interview-150/",description:"Official interview preparation plan.",type:"source"},
  {id:"cses",title:"CSES Problem Set",url:"https://cses.fi/problemset/",description:"Competitive programming practice.",type:"source"},
  {id:"handbook75",title:"Interview Handbook 75",url:"https://www.techinterviewhandbook.org/grind75/",description:"Link-only list from the existing MIT-licensed handbook dataset.",type:"preloaded"},
  {id:"grind75",title:"Grind 75",url:"https://www.techinterviewhandbook.org/grind75/",description:"Customize an interview study plan.",type:"source"},
  {id:"atcoder-dp",title:"AtCoder Educational DP",url:"https://atcoder.jp/contests/dp/tasks",description:"26 dynamic programming task links.",type:"preloaded"},
  {id:"codeforces",title:"Codeforces Problemset",url:"https://codeforces.com/problemset",description:"Competitive programming practice.",type:"source"}
];
const starter=[
 ["https://leetcode.com/problems/two-sum/","Arrays","easy"],
 ["https://leetcode.com/problems/valid-parentheses/","Stacks","easy"],
 ["https://leetcode.com/problems/binary-search/","Searching","easy"],
 ["https://leetcode.com/problems/maximum-subarray/","Arrays","medium"],
 ["https://leetcode.com/problems/reverse-linked-list/","Linked Lists","easy"],
 ["https://leetcode.com/problems/flood-fill/","Graphs","easy"],
 ["https://leetcode.com/problems/climbing-stairs/","Dynamic Programming","easy"],
 ["https://codeforces.com/problemset/problem/4/A","Math","easy"],
 ["https://cses.fi/problemset/task/1068","Math","easy"]
];
export function seedCatalog(id){
  if(id==="tars-starter")return starter.map(([url,topic,difficulty])=>({url,topic,difficulty}));
  if(id==="handbook75")return HANDBOOK_75.map(url=>({url,topic:"Uncategorized",difficulty:"unclassified"}));
  if(id==="atcoder-dp")return [..."abcdefghijklmnopqrstuvwxyz"].map(letter=>({url:`https://atcoder.jp/contests/dp/tasks/dp_${letter}`,topic:"Dynamic Programming",difficulty:"unclassified"}));
  return [];
}
