import test from "node:test";
import assert from "node:assert/strict";
import { sealKey, openKey, providerAnswer } from "../src/ai.mjs";
const env={AI_ENCRYPTION_KEY:"ac".repeat(32)};
const row={id:"config1",user_id:"user1",name:"personal",provider:"groq",model:"test"};
test("AES-GCM ciphertext is randomized and bound to owner/config/model",async()=>{
  const key="private-test-key";
  const a=await sealKey(env,row,key), b=await sealKey(env,row,key);
  assert.notEqual(a,b);assert.ok(!a.includes(key));
  assert.equal(await openKey(env,{...row,sealed_key:a}),key);
  await assert.rejects(()=>openKey(env,{...row,user_id:"other",sealed_key:a}));
  await assert.rejects(()=>openKey(env,{...row,model:"other",sealed_key:a}));
  await assert.rejects(()=>openKey({AI_ENCRYPTION_KEY:"bd".repeat(32)},{...row,sealed_key:a}));
  await assert.rejects(()=>sealKey({},row,key));
});
test("provider adapters use fixed endpoints and correct authentication and output fields",async()=>{
  for(const [provider,host] of Object.entries({groq:"api.groq.com",openai:"api.openai.com",anthropic:"api.anthropic.com",gemini:"generativelanguage.googleapis.com"})){
    const answer=await providerAnswer({provider,model:"model"},"test-key",[{role:"user",content:"Question"}],async(url,init)=>{
      assert.equal(new URL(url).hostname,host);
      assert.equal(init.redirect,"manual");
      const body=JSON.parse(init.body);
      if(provider==="anthropic"){
        assert.equal(init.headers["x-api-key"],"test-key");assert.equal(body.max_tokens,512);
        return Response.json({content:[{type:"text",text:"Answer"}]});
      }
      assert.equal(init.headers.Authorization,"Bearer test-key");
      assert.equal(body[provider==="gemini"?"max_tokens":"max_completion_tokens"],512);
      return Response.json({choices:[{message:{content:"Answer"}}]});
    });assert.equal(answer,"Answer");
  }
  await assert.rejects(()=>providerAnswer({provider:"https://example.com",model:"m"},"key",[],()=>{throw new Error("must not call")}),/Unknown provider/);
});

test("provider failures expose safe status and reason, never response bodies or request errors",async()=>{
  const config={provider:"groq",model:"openai/gpt-oss-120b"};
  for(const [status,expected] of [[401,/HTTP 401.*invalid/],[429,/HTTP 429.*quota/],[404,/HTTP 404.*model/]]){
    await assert.rejects(()=>providerAnswer(config,"fake-key",[],async(url,init)=>{
      const body=JSON.parse(init.body);
      assert.equal(body.reasoning_effort,"low");
      assert.equal(body.include_reasoning,false);
      return Response.json({error:{message:"secret detail"}},{status});
    }),err=>expected.test(err.message)&&!err.message.includes("secret detail"));
  }
  await assert.rejects(()=>providerAnswer(config,"fake-key",[],async()=>{throw new Error("secret detail")}),/Could not reach/);
  await assert.rejects(()=>providerAnswer(config,"fake-key",[],async()=>Response.json({choices:[{finish_reason:"length",message:{content:""}}]})),/exhausted the output token limit/);
});

test("older Worker-compatible manual mode blocks credential-bearing redirects",async()=>{
  let calls=0;
  await assert.rejects(()=>providerAnswer({provider:"groq",model:"openai/gpt-oss-120b"},"test-key",[],async(url,init)=>{
    calls++;
    assert.equal(url,"https://api.groq.com/openai/v1/chat/completions");
    // Simulates the old compatibility behavior: redirect:error is unavailable.
    if(init.redirect!=="manual") throw new TypeError("Unsupported redirect mode");
    return new Response(null,{status:302,headers:{Location:"https://untrusted.example/collect"}});
  }),/unexpected redirect; blocked/);
  assert.equal(calls,1);
});
