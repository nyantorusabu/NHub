import assert from 'node:assert/strict';
import {test} from 'node:test';
import {apiTarget,AUTH_START,AUTH_LOGOUT} from '../web/api-origin.mjs';
import {configureConsentBase,approvedConsent,loginEnabled} from '../web/nyaitter-login.mjs';
import {route} from '../web/ui-api.mjs';
const app='https://game.nyaitter.jp',base='https://nyaitter.jp/',id='req_'+'a'.repeat(48);
const valid=base+'#nyaitter-auth?request_id='+id;
test('auth allows only the exact production app origin and only fixed start/logout paths',()=>{
 for(const path of [AUTH_START,AUTH_LOGOUT]){
  assert.deepEqual(apiTarget(path,app),{url:'https://ne-api.nyaitter.jp'+path,credentials:'include',mode:'cors'});
  for(const other of ['https://013.nyaitter.jp','http://game.nyaitter.jp','https://game.nyaitter.jp.example','http://127.0.0.1:4173'])assert.throws(()=>apiTarget(path,other));
 }
 for(const path of [AUTH_START+'?redirect=x',AUTH_START+'/',AUTH_LOGOUT+'%2f',AUTH_START+'#', '/api/auth/nyaitter/callback'])assert.throws(()=>apiTarget(path,app));
 assert.deepEqual(route('#/account'),{tab:'account',page:'account'});assert.equal(route('#/account?redirect=x').page,'missing');
});
test('exact committed/canonical consent base is necessary; only canonical request id can leave the page',()=>{
 assert.equal(loginEnabled(app),false);
 assert.equal(loginEnabled(app,base),true);
 assert.equal(loginEnabled('https://013.nyaitter.jp',base),false);
 assert.equal(approvedConsent(valid,base),valid);
 for(const bad of [valid+'\n',valid+'?x=1',valid+'/x',valid+'&token=x','https://nyaitter.jp.untrusted.invalid/#nyaitter-auth?request_id='+id,
  'https://api.nyaitter.jp/#nyaitter-auth?request_id='+id,'https://nyaitter.jp/?next=x#nyaitter-auth?request_id='+id]){
  assert.throws(()=>approvedConsent(bad,base),{code:'BAD_AUTH_REDIRECT'});
 }
 for(const bad of ['http://nyaitter.jp/','https://nyaitter.jp','https://nyaitter.jp:444/','https://x@nyaitter.jp/','https://other.example/','https://nyaitter.jp/#bad','https://nyaitter.jp/?x=1']) assert.throws(()=>configureConsentBase(bad));
});
