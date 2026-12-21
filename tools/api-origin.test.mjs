import assert from 'node:assert/strict';
import {test} from 'node:test';
import {apiTarget} from '../web/api-origin.mjs';
test('only the exact game origin uses the designated Ne:Server',()=>{
 const route='/api/hub/catalog?kind=map';
 assert.deepEqual(apiTarget(route,'https://game.nyaitter.jp'),{url:'https://ne-api.nyaitter.jp/api/hub/catalog?kind=map',credentials:'include',mode:'cors'});
 for(const origin of ['http://localhost:8080','https://game.nyaitter.jp.example','https://013.nyaitter.jp',undefined]){
  assert.deepEqual(apiTarget(route,origin),{url:route,credentials:'same-origin',mode:'same-origin'});
 }
});
test('no API authority is taken from a path, fragment, or unrelated origin',()=>{
 for(const path of ['https://site.example/api/hub','//site.example/api/hub','/api/hub/../../private','/api/hub/%2e%2e/../../private','/api/hub/a#x','/play/013/api/original-catalogue']){
  assert.throws(()=>apiTarget(path,'https://game.nyaitter.jp'),TypeError);
 }
});
test('same version download path becomes an absolute API link in production',()=>{
 const path='/api/hub/catalog/map123/versions/2.0.0/file';
 assert.equal(apiTarget(path,'https://game.nyaitter.jp').url,'https://ne-api.nyaitter.jp'+path);
});
test('Hub reads and scoreboards send credentials only to the fixed production API',async()=>{
 const copy=globalThis.location;
 globalThis.location={origin:'https://game.nyaitter.jp'};
 try{
  const [{read},{createScoreboardClient}]=await Promise.all([import('../web/ui-api.mjs'),import('../web/scoreboard-client.mjs')]);
  const seen=[];
  const send=async(url,opts)=>{
   seen.push([url,opts.credentials,opts.mode,opts.redirect]);
   return Response.json({scoreboards:[],nextOffset:null});
  };
  await read('/api/hub/session',{},send);
  await createScoreboardClient(send).list();
  assert.deepEqual(seen,[
   ['https://ne-api.nyaitter.jp/api/hub/session','include','cors','error'],
   ['https://ne-api.nyaitter.jp/api/v1/scoreboards?limit=20&offset=0','include','cors','error'],
  ]);
 } finally{
  if(copy===undefined)delete globalThis.location;else globalThis.location=copy;
 }
});
