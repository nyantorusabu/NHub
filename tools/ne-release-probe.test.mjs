import {gameWasmDigest,verifyJudgeBytes} from './pages-game-wasm.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {verifyServer,verifySite,HUB,API} from './ne-release-probe.mjs';
const wasm=Uint8Array.from([0,97,115,109,1,0,0,0]),wasmDigest=gameWasmDigest(wasm),other=Uint8Array.from([...wasm,0,1,0]);
const consent='https://nyaitter.jp/',hub='a'.repeat(40),game='b'.repeat(40);
function transport(inhibit='',history=[]){
 return async (href,options)=>{
  const u=new URL(href),p=u.pathname,method=options.method??'GET',origin=options.headers?.origin;
  history.push({href,method,origin});
  const base={vary:'Origin','cache-control':'private, no-store','access-control-allow-origin':inhibit==='cors'?'*':HUB,'access-control-allow-credentials':'true'};
  if(origin==='https://unauthorized.invalid')return new Response(null,{status:403});
  if(u.origin===API){
   if(p==='/readyz'||p==='/healthz')return new Response(null,{status:404});
   if(p==='/api/hub/session'){
    if(inhibit==='htmlFallback')return new Response('<html/>',{headers:{'content-type':'text/html'}});
    return Response.json({user:null},{headers:base});
   }
   if(method==='OPTIONS')return new Response(null,{status:204,headers:{...base,'access-control-allow-methods':'POST','access-control-allow-headers':'content-type'}});
   if(p==='/api/hub/catalog')return Response.json({items:[],nextCursor:null},{headers:base});
   if(p==='/api/v1/scoreboards')return Response.json({scoreboards:[],nextOffset:null,
    ...u.searchParams.get('judge')==='note'&&{replayJudgeVersion:'ne013-judge-note-v2'}},{headers:base});
  }
  if(u.origin===HUB){
   if(p==='/ne-build.json')return Response.json({commit:hub,gameCommit:inhibit==='pin'?hub:game,hub:'/',game:'/play/013/',gameWasmSha256:wasmDigest});
   if(p==='/')return new Response('<title>Ne:Hub</title>',{headers:{'content-type':'text/html'}});
   if(p==='/play/013/')return new Response('<title>Ne:Laser</title>',{headers:{'content-type':'text/html'}});
   if(p==='/play/013/api/original-catalogue')return Response.json([{title:'synthetic'}]);
   if(p==='/play/013/rustlaser.wasm')return new Response(inhibit==='wrongWasm'?other:wasm,{headers:{'content-type':'application/wasm'}});
  }
  return new Response(null,{status:404});
 };
}
test('readonly gate uses only public JSON and approved CORS, even when health/readiness endpoints are private',async()=>{
 const log=[];await verifyServer(transport('',log),consent,'true');
 assert.deepEqual(log.map(({href,method})=>[new URL(href).pathname,method]),[
  ['/api/hub/session','GET'],['/api/hub/catalog','GET'],['/api/v1/scoreboards','GET'],['/api/v1/scoreboards','GET'],
  ['/api/auth/nyaitter/start','OPTIONS'],['/api/auth/nyaitter/start-game','OPTIONS'],['/api/auth/nyaitter/logout','OPTIONS'],
  ['/api/hub/catalog','OPTIONS'],['/api/v1/score-submissions','OPTIONS'],['/api/hub/session','GET']
 ]);
 for(const mode of ['cors','htmlFallback'])await assert.rejects(verifyServer(transport(mode),consent,'true'));
 await assert.rejects(verifyServer(transport(),false,'true'));
});
test('positive public data alone cannot authorize publication, exact operator attestation checked before network',async()=>{
 const log=[];
 for(const flag of [null,'','false','TRUE',true]){
  await assert.rejects(verifyServer(transport('',log),consent,flag),/operator EA readiness attestation/);
 }
 assert.deepEqual(log,[]);
});
test('the published static routes cannot substitute another pinned game for the reviewed one',async()=>{
 await verifySite(hub,game,transport(),wasmDigest);
 await assert.rejects(verifySite(hub,game,transport('pin'),wasmDigest));
 assert.ok(WebAssembly.validate(other));await assert.rejects(verifySite(hub,game,transport('wrongWasm'),wasmDigest),/reviewed judge/);
 assert.throws(()=>verifyJudgeBytes(wasm,wasmDigest,gameWasmDigest(other)),/digests must match/);
});
