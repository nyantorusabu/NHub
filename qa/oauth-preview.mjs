// HTTPS loopback only. All identity/consent/profiles and tokens are synthetic.
// The browser still performs actual credentialed CORS and host cookie handling.
import {createServer} from 'node:https';
import {createServer as createProxy} from 'node:http';
import {createConnection} from 'node:net';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {once} from 'node:events';
import {Readable} from 'node:stream';
import {createNyaitterAppAuth} from '../../nserver-nyaitter-auth/src/nyaitter-app-auth.mjs';
import {withOriginPolicy} from '../../nserver-nyaitter-auth/src/origin-policy.mjs';
const [staging,cert,key]=process.argv.slice(2);
const app='https://game.nyaitter.jp',api='https://ne-api.nyaitter.jp',consent='https://nyaitter.jp/',issuer='https://api.nyaitter.jp';
const fixtureId='req_'+'a'.repeat(48),code='authcode_'+'b'.repeat(64),scope=['profile:read','continuous_access'];
const owner={id:99,name:'合成テストアカウント'},appId='nhub-qa-app',token='nyauth_'+'c'.repeat(32)+'_'+'d'.repeat(64);
let mode='ok',lastState;
const provider=createNyaitterAppAuth({apiOrigin:api,appOrigin:app,issuerOrigin:issuer,consentBase:consent,appId,apiToken:'local-only-fixture-not-a-credential',
 fetcher:async(url,init)=>{
  if(!url.startsWith(issuer+'/server/api/nyaitter-auth/'))throw Error('external request forbidden');
  const tail=new URL(url).pathname.split('/').at(-1);
  if(tail==='initiate'){
   const request=JSON.parse(init.body);
   if(request.redirect_uri!==api+'/api/auth/nyaitter/callback'||request.app_id!==appId||request.scopes.join()!==scope.join())throw Error('fixture contract mismatch');
   lastState=request.state;
   return Response.json({success:true,request_id:fixtureId,auth_url:(mode==='bad'?'https://example.invalid/':consent)+'#nyaitter-auth?request_id='+fixtureId});
  }
  if(tail==='token'){
   const request=JSON.parse(init.body);
   if(request.code!==code)throw Error('incorrect test code');
   return Response.json({success:true,token_type:'Bearer',access_token:token,granted_scopes:scope,user:owner});
  }
  if(tail==='userinfo'&&init.headers.authorization==='Bearer '+token)return Response.json({success:true,app_id:appId,scopes:scope,user:owner});
  return Response.json({}, {status:401});
 }
});
const handle=withOriginPolicy(async req=>{
 const p=new URL(req.url).pathname;
 if(p==='/api/hub/session'){
  const user=await provider.authenticate(req);
  return Response.json({user:user&&{id:user.id,displayName:user.displayName}});
 }
 if(p==='/api/v1/scoreboards')return Response.json({scoreboards:[],nextOffset:null});
 return provider.handle(req);
},{appOrigin:app,apiOrigin:api});
const mime={'.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html','.wasm':'application/wasm'};
const serve=async req=>{
 const host=req.headers.host;
 if(!['game.nyaitter.jp','nyaitter.jp','ne-api.nyaitter.jp'].includes(host))return new Response(null,{status:421});
 const url=new URL(req.url,'https://'+host);
 if(host==='ne-api.nyaitter.jp')return handle(new Request(url,{method:req.method,headers:req.headers,
  ...(['POST','PUT'].includes(req.method)&&Number(req.headers['content-length']??0)>0?{body:Readable.toWeb(req),duplex:'half'}:{})}));
 if(host==='nyaitter.jp'&&url.pathname==='/')return new Response('<!doctype html><title>合成の認可画面</title><h1>テスト認可のみ</h1><a href="'+api+'/api/auth/nyaitter/callback?state='+lastState+'&amp;code='+code+'">合成認可を続ける</a>',{headers:{'content-type':'text/html; charset=utf-8'}});
 if(url.pathname==='/qa-set-deny'){
  mode='bad';return Response.json({ok:true});
 }
 const stem=join(resolve(staging),decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
 if(!stem.startsWith(resolve(staging)+'/'))return new Response(null,{status:404});
 try{
  return new Response(await readFile(stem),{headers:{'content-type':mime[stem.slice(stem.lastIndexOf('.'))]||'application/octet-stream'}});
 }catch{return new Response(null,{status:404});}
};
const server=createServer({cert:await readFile(cert),key:await readFile(key)},async(req,res)=>{
 try{
  const out=await serve(req);res.statusCode=out.status;
  for(const [k,v] of out.headers)if(k!=='set-cookie')res.setHeader(k,v);
  if(out.headers.has('set-cookie'))res.setHeader('set-cookie',out.headers.getSetCookie());
  res.end(Buffer.from(await out.arrayBuffer()));
 }catch{res.writeHead(500).end();}
}).listen(0,'127.0.0.1');await once(server,'listening');
// CONNECT only to the one local TLS listener for the three fixed test names.
const proxy=createProxy((_req,res)=>{res.writeHead(403).end();});
proxy.on('connect',(req,socket,head)=>{
 if(!['game.nyaitter.jp:443','ne-api.nyaitter.jp:443','nyaitter.jp:443'].includes(req.url)){socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');return;}
 const upstream=createConnection({port:server.address().port,host:'127.0.0.1'},()=>{
  socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
  if(head.length)upstream.write(head);
  socket.pipe(upstream);upstream.pipe(socket);
 });
 socket.on('error',()=>upstream.destroy());upstream.on('error',()=>socket.destroy());
});
proxy.listen(0,'127.0.0.1');await once(proxy,'listening');
console.log(proxy.address().port);
process.on('SIGTERM',()=>{proxy.closeAllConnections();proxy.close();server.closeAllConnections();server.close();});
