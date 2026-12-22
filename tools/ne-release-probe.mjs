import {verifyJudgeBytes,validGameWasmDigest} from './pages-game-wasm.mjs';
// Production probe: readonly. It never signs in, uploads or registers assets.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {configureConsentBase} from '../web/nyaitter-login.mjs';

export const HUB='https://game.nyaitter.jp',API='https://ne-api.nyaitter.jp';
const hash=id=>typeof id==='string'&&/^[0-9a-f]{40}$/.test(id);
const run=(send,path,init={})=>send(path,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
const bad=(path,resp)=>path+' expected release response, got HTTP '+resp.status;
async function json(send,path,init={}){
 const resp=await run(send,path,init);
 assert.equal(resp.status,200,bad(path,resp));
 assert.match(resp.headers.get('content-type')||'',/^application\/json(?:\s*;|$)/i,path+' must return JSON');
 return {data:await resp.json(),resp};
}
function cross(resp){
 assert.equal(resp.headers.get('access-control-allow-origin'),HUB);
 assert.equal(resp.headers.get('access-control-allow-credentials'),'true');
 assert.ok((resp.headers.get('vary')||'').toLowerCase().split(',').map(s=>s.trim()).includes('origin'));
 assert.match(resp.headers.get('cache-control')||'',/\bno-store\b/i);
}
export async function verifyServer(send=fetch,consent=process.env.NE_NYAITTER_CONSENT_BASE,attested=process.env.NE_PAGES_RELEASE_READY){
 // The operator confirms server dependencies from the private environment and
 // exercises real OAuth/uploads/ranking before enabling publication. Public
 // probes verify only public browser contracts, never operational health URLs.
 assert.equal(attested,'true','Missing operator EA readiness attestation (NE_PAGES_RELEASE_READY)');
 configureConsentBase(consent);
 const oneOrigin={origin:HUB};
 for(const [path,check] of [
  ['/api/hub/session',body=>body?.user===null],
  ['/api/hub/catalog?kind=map&limit=1',body=>Array.isArray(body?.items)&&Object.hasOwn(body,'nextCursor')],
  ['/api/v1/scoreboards?limit=1&offset=0',body=>Array.isArray(body?.scoreboards)&&Object.hasOwn(body,'nextOffset')],
  ['/api/v1/scoreboards?limit=1&offset=0&judge=note',body=>Array.isArray(body?.scoreboards)&&
    Object.hasOwn(body,'nextOffset')&&body.replayJudgeVersion==='ne013-judge-note-v2'],
 ]){
  const {data,resp}=await json(send,API+path,{headers:oneOrigin});
  cross(resp);assert.ok(check(data),path+' did not return the application schema');
 }
 for(const [path,contentType] of [['/api/auth/nyaitter/start',false],['/api/auth/nyaitter/start-game',false],['/api/auth/nyaitter/logout',false],['/api/hub/catalog',true],['/api/v1/score-submissions',true]]){
  const proof=await run(send,API+path,{method:'OPTIONS',headers:{...oneOrigin,'access-control-request-method':'POST',...(contentType?{'access-control-request-headers':'content-type'}:{})}});
  assert.equal(proof.status,204,bad(path,proof));
  cross(proof);assert.ok((proof.headers.get('access-control-allow-methods')||'').split(',').map(s=>s.trim()).includes('POST'));
  if(contentType)assert.match(proof.headers.get('access-control-allow-headers')||'',/\bcontent-type\b/i);
 }
 // Negative allowlist check uses a non-routable, credential-free Origin.
 const deny=await run(send,API+'/api/hub/session',{headers:{origin:'https://unauthorized.invalid'}});
 assert.equal(deny.status,403);assert.equal(deny.headers.get('access-control-allow-origin'),null);
}
export async function verifySite(expected,game,send=fetch,expectedWasm=process.env.NE_PAGES_JUDGE_SHA256){
 assert.ok(hash(expected)&&hash(game),'Both exact GitHub commit IDs are required');
 assert.ok(validGameWasmDigest(expectedWasm),'Approved matching judge SHA-256 required');
 const {data}=await json(send,HUB+'/ne-build.json?release='+expected);
 assert.equal(data?.commit,expected);assert.equal(data?.gameCommit,game);
 assert.equal(data?.hub,'/');assert.equal(data?.game,'/play/013/');
 assert.equal(data?.gameWasmSha256,expectedWasm);
 for(const [path,mark] of [['/',/Ne:Hub/],['/play/013/',/Ne:Laser/]]){
  const doc=await run(send,HUB+path);
  assert.equal(doc.status,200,bad(path,doc));assert.match(doc.headers.get('content-type')||'',/^text\/html/i);assert.match(await doc.text(),mark);
 }
 const wasm=await run(send,HUB+'/play/013/rustlaser.wasm');
 assert.equal(wasm.status,200);assert.match(wasm.headers.get('content-type')||'',/^application\/wasm/i);
 verifyJudgeBytes(await wasm.arrayBuffer(),expectedWasm);
 // Currently the logical route has no .json extension; Pages may set a generic
 // media type. Game calls response.json(), so validate the body, not a suffix.
 const cat=await run(send,HUB+'/play/013/api/original-catalogue');
 assert.equal(cat.status,200);const charts=await cat.json();
 assert.ok(Array.isArray(charts)&&charts.length>0&&typeof charts[0]?.title==='string','Original chart index is absent');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv[2]==='--site'){
  // New default-branch deploys may still be propagating. Retrying here only
  // consumes readonly paths and never retries the deployment itself.
  for(let attempt=1;;attempt++){
   try{await verifySite(process.argv[3],process.argv[4]);break;}
   catch(e){if(attempt>=4)throw e;await new Promise(r=>setTimeout(r,3000));}
  }
  console.log('Published Hub/game commits, nested route, WASM and catalogue verified.');
 }else{
  await verifyServer();
  console.log('Public server contracts and CORS passed. Operator attestation supplies the separate full EA acceptance check.');
 }
}
