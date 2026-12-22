/** Read-only HTTP handler for a TLS reverse proxy/static origin. No activation endpoint or worker. */
import {readFile} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {createHash} from 'node:crypto';
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.wasm':'application/wasm','.gif':'image/gif','.woff2':'font/woff2'};
export function staticHandler({store,legacyAliases}){
 const metadata=new Map();
 return async(q,r)=>{
  const fail=c=>{r.writeHead(c,{'cache-control':'no-store'});r.end();};
  if(!['GET','HEAD'].includes(q.method))return fail(405);
  const u=new URL(q.url,'https://game.nyaitter.jp');
  if(u.pathname==='/play/013'){r.writeHead(308,{location:'/play/013/'+u.search,'cache-control':'public, no-cache'});return r.end();}
  const p=u.pathname==='/'?'index.html':u.pathname==='/play/013/'?'play/013/index.html':u.pathname.slice(1);
  if(!p.split('/').every(s=>/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(s)))return fail(404);
  const im=p.startsWith('ne-releases/');if(im&&!/^ne-releases\/[a-f0-9]{64}\//.test(p))return fail(404);
  const live=['index.html','play/013/index.html','ne-build.json'].includes(p);
  if(!im&&!live&&(!legacyAliases||['CNAME','.nojekyll'].includes(p)))return fail(404);
  const file=join(im?join(store,'public'):live?join(store,'current'):legacyAliases,p);
  try{
   // The directory and frozen aliases are installed exclusively from sealed local build artifacts, never user uploads.
   const b=await readFile(file);let et=im&&metadata.get(p);
   if(!et){et='"'+createHash('sha256').update(b).digest('hex')+'"';if(im&&metadata.size<32768)metadata.set(p,et);}
   r.setHeader('Cache-Control',im?'public, max-age=31536000, immutable':'public, no-cache');
   r.setHeader('ETag',et);r.setHeader('X-Content-Type-Options','nosniff');
   if(q.headers['if-none-match']===et){r.writeHead(304);return r.end();}
   r.writeHead(200,{'content-type':p.endsWith('/api/original-catalogue')?'application/json':types[extname(p)]||'application/octet-stream','content-length':b.length});r.end(q.method==='HEAD'?undefined:b);
  }catch(e){if(e.code==='ENOENT'||e.code==='ENOTDIR'||e.code==='EISDIR')return fail(404);return fail(500);}
 };
}
