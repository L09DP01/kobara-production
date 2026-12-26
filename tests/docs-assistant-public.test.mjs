import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import vm from 'node:vm';

const stubs = {
  '@/lib/server/openai': 'export const openAIKey=()=>"fixture"; export const openAIModel=()=>"fixture"; export const generateText=async input=>{globalThis.captured=input;return {text:globalThis.answer}};',
  'next/headers': 'export const headers=async()=>new Headers();',
  '@/lib/server/security/rate-limit': 'export const getClientIp=()=>"fixture"; export const aiChatLimiter={limit:async()=>({success:true})};',
};
const output = await build({entryPoints:['src/app/api/docs/ai/chat/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/.*/},args=>Object.hasOwn(stubs,args.path)?{path:args.path,namespace:'fixture'}:undefined);
  b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:stubs[args.path],loader:'js'}));
}}]});

test('docs assistant uses the public guides and rejects private implementation details in answers', async () => {
  const context = {module:{exports:{}},exports:{},Headers,Request,Response,AbortSignal,console,answer:'Utilisez le SDK navigateur et vérifiez le paiement côté serveur.'};
  vm.runInNewContext(output.outputFiles[0].text,context);
  const post=context.module.exports.POST;
  const request=()=>new Request('https://docs.kobara.app/api/docs/ai/chat',{method:'POST',body:JSON.stringify({page:'INJECT_PAGE_METADATA',messages:[{role:'user',content:'Comment intégrer carte ?'}]})});
  const response=await post(request());
  assert.equal(response.status,200);
  assert.match(await response.text(),/SDK navigateur/);
  assert.match(context.captured.system,/moncash, natcash et paypal/);
  assert.match(context.captured.system,/SESSION_NOT|SESSION_UNAVAILABLE/);
  assert.doesNotMatch(context.captured.system,/INJECT_PAGE_METADATA/);
  context.answer='Configurez STRIPE_SECRET_KEY dans votre intégration.';
  const blocked=await post(request());
  assert.equal(blocked.status,200);
  assert.doesNotMatch(await blocked.text(),/STRIPE_SECRET_KEY/);
});
