// Alternate formats deterministically so an interrupted generation resumes the same question type.
export function isDescriptivePosition(mode: string, position: number): boolean {
  return mode === "DESCRIPTIVE" || (mode === "MIXED" && position % 2 === 0);
}
export function suggestedDifficulty(scores: number[]): "EASY"|"MEDIUM"|"HARD" {
  const valid=scores.filter(score=>Number.isFinite(score)&&score>=0&&score<=10);
  if(valid.length<3)return "EASY";
  const average=valid.reduce((sum,score)=>sum+score,0)/valid.length;
  return average>=8.5?"HARD":average>=6?"MEDIUM":"EASY";
}
