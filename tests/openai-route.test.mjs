import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { requestOpenAIText, OPENAI_COMPLEX_MODEL } from '../src/lib/server/openai-request.ts';

function loadRoute(overrides) {
  const filename = new URL('../src/app/api/docs/ai/chat/route.ts', import.meta.url);
  const source = readFileSync(filename, 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true} }).outputText;
  const module = {exports:{}};
  const defaults = {
    'next/headers': {headers: async () => new Headers()},
    '@/content/docs/generated': {DOC_SLUGS:['moncash-api'], getDocContent: () => 'The MonCash test docs'},
    '@/lib/server/security/rate-limit': {aiChatLimiter:{limit:async()=>({success:true,reset:Date.now()+1000})},getClientIp:()=> 'test-ip'},
    '../../../../../../public/openapi.json': {openapi:'3.0.0',paths:{'/payments':{}}},
  };
  const modules = {...defaults,...overrides};
  new Function('require','exports','module',code)(name => {if(!(name in modules)) throw new Error('Unexpected import: '+name);return modules[name];},module.exports,module);
  return module.exports.POST;
}
const validReq=()=>new Request('http://localhost/api/docs/ai/chat',{method:'POST',body:JSON.stringify({messages:[{role:'user',content:'Kijan pou m entegre MonCash?'}],page:'moncash-api'})});

test('Docs chat endpoint returns the real text response contract with OpenAI and sources',async()=>{
  let sent=0;
  const post=loadRoute({'@/lib/server/openai':{hasOpenAIConfiguration:()=>true,getOpenAIModel:()=>OPENAI_COMPLEX_MODEL,OPENAI_COMPLEX_MODEL,generateOpenAIText:(input)=>requestOpenAIText(input,'test-only',async(url,init)=>{sent++;const body=JSON.parse(init.body);assert.match(body.messages[0].content,/The MonCash test docs/);assert.match(body.messages[0].content,/\/payments/);assert.match(body.messages[1].content,/entegre MonCash/);assert.equal(body.model,OPENAI_COMPLEX_MODEL);return Response.json({choices:[{finish_reason:'stop',message:{content:'Men repons lan.'}}]});})}});
  const response=await post(validReq());
  assert.equal(response.status,200);
  assert.equal(await response.text(),'Men repons lan.');
  assert.match(response.headers.get('content-type'),/text\/plain/);
  assert.equal(sent,1);
});

test('Docs endpoint returns 503 without key or for provider errors, 400 for invalid messages and 429 for rate limit',async()=>{
  const ai={hasOpenAIConfiguration:()=>false,getOpenAIModel:()=>OPENAI_COMPLEX_MODEL,OPENAI_COMPLEX_MODEL,generateOpenAIText:()=>assert.fail('should not call provider')};
  const post=loadRoute({'@/lib/server/openai':ai});
  assert.equal((await post(validReq())).status,503);
  assert.equal((await post(new Request('http://localhost/api/docs/ai/chat',{method:'POST',body:JSON.stringify({messages:[{role:'system',content:'bad'}]})}))).status,400);
  const providerError=loadRoute({'@/lib/server/openai':{...ai,hasOpenAIConfiguration:()=>true,generateOpenAIText:async()=>{throw new Error('mock unavailable')}}});
  assert.equal((await providerError(validReq())).status,503);
  const limited=loadRoute({'@/lib/server/openai':ai,'@/lib/server/security/rate-limit':{aiChatLimiter:{limit:async()=>({success:false,reset:Date.now()+1000})},getClientIp:()=> 'test-ip'}});
  const response=await limited(validReq());
  assert.equal(response.status,429);
  assert.ok(response.headers.get('retry-after'));
});
