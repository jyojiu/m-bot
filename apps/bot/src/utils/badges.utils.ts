export function badgesFor(stats: { assessments:number; milestones:number; exercises:number; streak:number; confirmed:number; reported:number }) {
  const all = stats.confirmed + stats.reported;
  return [
    { name:"First Steps", obtained:stats.assessments>=1, description:"Complete an assessment" },
    { name:"Road Builder", obtained:stats.milestones>=5, description:"Complete five roadmap milestones" },
    { name:"Code Crafter", obtained:stats.exercises>=5, description:"Review five distinct coding exercises" },
    { name:"Consistent Learner", obtained:stats.streak>=7, description:"Maintain a current seven-day streak" },
    { name:"Problem Solver", obtained:all>=10, description:"Record ten unique problems" },
    { name:"Century", obtained:all>=100, description:"Record one hundred unique problems" },
    { name:"Public Profile Solver", obtained:stats.confirmed>=25, description:"Import 25 accepted Codeforces problems (handle ownership unverified)" }
  ];
}
