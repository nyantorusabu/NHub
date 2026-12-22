import test from 'node:test';
import assert from 'node:assert/strict';
import {createHubPublication} from '../web/hub-publication.mjs';

const location={origin:'https://game.nyaitter.jp'},api='https://ne-api.nyaitter.jp';
const u={id:'dedicated-opaque-subject',displayName:'QA participant'};
const quota={availableBytes:1_000_000,maxFileBytes:1_000_000,mapMaxBytes:10_000_000};
const item={id:'1a2b723b-9f03-43ac-9c7e-d6efc05a1726',version:'1.0',title:'Original Map',kind:'map',format:'rlmap',status:'pending'};
const form={kind:'map',title:'Original Map',version:'1.0',license:'Fixture rights',rightsConfirmed:true,expectedAccount:u.id,quota};
const file=new File(['independent QA data'],'fixture.rlmap',{type:'application/octet-stream'});
test('sharing submit protocol, one fixed authenticated POST, expected session and exact receipt',async()=>{
 const calls=[];
 const send=async(raw,opts)=>{
  assert.equal(opts.credentials,'include');assert.equal(opts.mode,'cors');assert.equal(opts.redirect,'error');
  const url=new URL(raw);assert.equal(url.origin,api);calls.push([url.pathname,opts.method??'GET']);
  if(url.pathname==='/api/hub/session')return Response.json({user:u});
  if(url.pathname==='/api/hub/storage')return Response.json(quota);
  assert.equal(url.pathname,'/api/hub/catalog');
  assert.equal(opts.body.get('expectedAccount'),u.id);
  assert.equal(opts.body.get('file'),file);
  assert.equal(opts.body.get('rightsConfirmed'),'true');
  return Response.json({item},{status:201});
 };
 const client=createHubPublication({location,send});
 assert.equal((await client.inspect()).max,1000000);
 assert.deepEqual(await client.submit(file,form),item);
 assert.equal(calls.filter(x=>x[1]==='POST').length,1);
});
test('account switch, unconfirmed content, malformed receipt and network ambiguity never automatically retry',async()=>{
 let attempts=0,swap=true,broken=false;
 const client=createHubPublication({location,send:async(url,opts)=>{
  if(url.endsWith('/session'))return Response.json({user:swap?{...u,id:'different'}:u});
  attempts++;if(broken)throw new TypeError('connection reset');
  return Response.json({item:{...item,status:'published'}},{status:201});
 }});
 await assert.rejects(client.submit(file,form),e=>e.code==='ACCOUNT_CHANGED'); assert.equal(attempts,0);
 swap=false;await assert.rejects(client.submit(file,{...form,rightsConfirmed:false}));assert.equal(attempts,0);
 await assert.rejects(client.submit(file,form),e=>e.code==='RECEIPT_UNCONFIRMED');assert.equal(attempts,1);
 broken=true;await assert.rejects(client.submit(file,form),e=>e.code==='RECEIPT_UNCONFIRMED');assert.equal(attempts,2);
});
