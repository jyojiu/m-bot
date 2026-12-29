import {test} from "node:test";
import assert from "node:assert/strict";
import {parseFlashcards,parseInterviewQuestion,parseInterviewTurn} from "../src/utils/learning-output.utils.ts";
test("flashcard output must have exact bounded count",()=>{
  assert.equal(parseFlashcards('{"cards":[{"question":"A","answer":"B"}]}',1).length,1);
  assert.throws(()=>parseFlashcards('{"cards":[]}',1));
});
test("interview feedback validates score and requires a follow-up except final",()=>{
  assert.equal(parseInterviewQuestion('{"question":"Explain arrays."}'),"Explain arrays.");
  assert.equal(parseInterviewTurn('{"score":7,"feedback":"Good","nextQuestion":"Explain lists."}',false).score,7);
  assert.throws(()=>parseInterviewTurn('{"score":11,"feedback":"Good"}',true));
  assert.throws(()=>parseInterviewTurn('{"score":3,"feedback":"Try again"}',false));
});
