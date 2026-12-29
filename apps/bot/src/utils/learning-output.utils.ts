function parse(content:string):unknown {
  return JSON.parse(content.trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""));
}
function bounded(value:unknown,max:number):string {
  if(typeof value!=="string"||!value.trim()||value.trim().length>max)throw new Error("Invalid AI response text.");
  return value.trim();
}
export function parseFlashcards(content:string,count:number){
  const data=parse(content);
  if(!data||typeof data!=="object"||!("cards" in data)||!Array.isArray(data.cards)||data.cards.length!==count)throw new Error("Invalid flashcard count.");
  return data.cards.map((card:unknown)=>{
    if(!card||typeof card!=="object"||!("question" in card)||!("answer" in card))throw new Error("Invalid card.");
    return {question:bounded(card.question,500),answer:bounded(card.answer,1500)};
  });
}
export function parseInterviewQuestion(content:string){
  const data=parse(content);
  if(!data||typeof data!=="object"||!("question" in data))throw new Error("Invalid interview question.");
  return bounded(data.question,1000);
}
export function parseInterviewTurn(content:string,final:boolean){
  const data=parse(content);
  if(!data||typeof data!=="object"||!("score" in data)||typeof data.score!=="number"||!Number.isInteger(data.score)||data.score<0||data.score>10||!("feedback" in data))throw new Error("Invalid interview evaluation.");
  const next=final?null:("nextQuestion" in data?bounded(data.nextQuestion,1000):null);
  if(!final&&!next)throw new Error("Next interview question missing.");
  return {score:data.score,feedback:bounded(data.feedback,1200),nextQuestion:next};
}
