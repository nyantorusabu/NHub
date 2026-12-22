/** Offline immutable cohort builder. append/activate against a dedicated static-only directory.
 * Never delete retained generations. No OAuth, application DB, private files or external endpoint here. */
import {readFile,writeFile,mkdir,mkdtemp,readdir,lstat,rename,symlink,readlink,rm,rmdir} from 'node:fs/promises';
import {join,resolve,sep,relative,posix} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const digest=x=>createHash('sha256').update(x).digest('hex');
const H64=/^[a-f0-9]{64}$/,H40=/^[a-f0-9]{40}$/;
const docs=['index.html','play/013/index.html'];
const dir='ne-releases';
const bytes=async(root,p)=>readFile(join(root,p));
const fmt=x=>JSON.stringify(x)+'\n';
const safe=p=>typeof p==='string'&&p.split('/').every(s=>/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(s)&&s!=='.'&&s!=='..');
async function files(root,sub=''){
 let out=[];
 for(const d of await readdir(join(root,sub),{withFileTypes:true})){
  const p=sub?sub+'/'+d.name:d.name;
  if(!sub&&d.name==='.nojekyll'&&d.isFile())continue;
  assert(safe(p)&&!d.isSymbolicLink(),'Unsafe static asset '+p);
  if(d.isFile())out.push(p);else{assert(d.isDirectory());out.push(...await files(root,p));}
 }
 return out.sort();
}
function patchHtml(source,doc,id,items){
 assert(!/<base\b/i.test(source),'Keep canonical HTML as the document base (OAuth, fragment links and storage).');
 return source.replace(/<(script|link|img)\b[^>]*>/gi,tag=>tag.replace(/\b(src|href)=(["'])([^"']*)\2/gi,(all,attr,q,u)=>{
  if(!u.startsWith('./'))throw Error('Unexpected local asset reference '+u);
  const p=posix.join(posix.dirname(doc),u);assert(Object.hasOwn(items,p),'Missing asset '+p);
  return attr+'='+q+'/'+dir+'/'+id+'/'+p+q;
 }));
}
async function put(root,p,buf){await mkdir(posix.dirname(join(root,p)),{recursive:true});await writeFile(join(root,p),buf,{flag:'wx'});}
async function existing(p){try{return await lstat(p);}catch(e){if(e.code==='ENOENT')return null;throw e;}}
const edition=(root,id)=>join(root,'editions',id);
const assetSet=(root,id)=>join(root,'public',dir,id);
function checkID(id){assert(H64.test(id),'Exact SHA-256 release ID required');}
async function equality(root,expected){assert.deepEqual(await files(root),Object.keys(expected).sort());for(const [p,h] of Object.entries(expected))assert.equal(digest(await bytes(root,p)),h,'Mismatch: '+p);}
async function install(tmp,dest,expected){const old=await existing(dest);if(!old){try{await rename(tmp,dest);return;}catch(e){if(e.code!=='ENOTEMPTY'&&e.code!=='EEXIST')throw e;}}else assert(old.isDirectory()&&!old.isSymbolicLink());await equality(dest,expected);}
export async function seal(input,store){
 input=resolve(input);store=resolve(store);assert(input!==store&&!input.startsWith(store+sep)&&!store.startsWith(input+sep));
 const source=JSON.parse(await bytes(input,'ne-build.json'));
 assert(H40.test(source.commit)&&H40.test(source.gameCommit)&&H64.test(source.gameWasmSha256)&&source.hub==='/'&&source.game==='/play/013/');
 assert(!await existing(join(input,'manifest.json')),'Reserved immutable manifest');
 const all=(await files(input)).filter(p=>!['CNAME','ne-build.json',...docs].includes(p));assert(!all.some(x=>x.endsWith('.html')||x.startsWith(dir+'/')),'New document or reserved input requires review');
 const items=Object.fromEntries(await Promise.all(all.map(async p=>[p,digest(await bytes(input,p))])));
 assert.equal(items['play/013/rustlaser.wasm'],source.gameWasmSha256);for(const p of ['nyaitter-login.mjs','play/013/main.mjs','play/013/api/original-catalogue'])assert(items[p]);
 const html=Object.fromEntries(await Promise.all(docs.map(async p=>[p,(await bytes(input,p)).toString()])));
 const descriptor={format:1,source,assets:items,htmlSource:Object.fromEntries(docs.map(p=>[p,digest(html[p])]))},id=digest(fmt(descriptor));checkID(id);
 const base=join(store,'public',dir),epochs=join(store,'editions');await mkdir(base,{recursive:true});await mkdir(epochs,{recursive:true});
 const tmp=await mkdtemp(join(store,'sealed-'));
 try{
  const pubs=join(tmp,'assets'),pointers=join(tmp,'pointers');
  for(const [p,hash] of Object.entries(items)){const b=await bytes(input,p);assert.equal(digest(b),hash,'Input changed');await put(pubs,p,b);}
  await put(pubs,'manifest.json',fmt(descriptor));const expected={...items,'manifest.json':id};
  await equality(pubs,expected);await install(pubs,assetSet(store,id),expected);
  const ptr={};
  for(const doc of docs){const b=patchHtml(html[doc],doc,id,items);await put(pointers,doc,b);ptr[doc]=digest(b);}
  const release={...source,release:id,manifest:'/'+dir+'/'+id+'/manifest.json',entrySha256:ptr};
  await put(pointers,'ne-build.json',fmt(release));await install(pointers,edition(store,id),{...ptr,'ne-build.json':digest(fmt(release))});
 }finally{await rm(tmp,{recursive:true,force:true});}
 return id;
}
export async function audit(store,id){
 checkID(id);const obj=assetSet(store,id),pointer=edition(store,id);
 const mb=await bytes(obj,'manifest.json');assert.equal(digest(mb),id);const meta=JSON.parse(mb);
 assert(Object.entries(meta.assets).every(([p,h])=>safe(p)&&H64.test(h)));await equality(obj,{...meta.assets,'manifest.json':id});
 const rb=await bytes(pointer,'ne-build.json'),r=JSON.parse(rb);assert.equal(r.release,id);assert.equal(r.manifest,'/'+dir+'/'+id+'/manifest.json');for(const k of Object.keys(meta.source))assert.deepEqual(r[k],meta.source[k]);
 assert.deepEqual(Object.keys(r.entrySha256).sort(),docs);
 await equality(pointer,{...r.entrySha256,'ne-build.json':digest(rb)});
 // Independently bind the served document to the source-HTML digest inside the immutable descriptor.
 // The mutable stamp and an HTML file cannot validate one another if both are accidentally replaced together.
 const prefix='/'+dir+'/'+id+'/';
 for(const d of docs){
  const html=(await bytes(pointer,d)).toString();
  const src=html.replace(/<(script|link|img)\b[^>]*>/gi,tag=>tag.replace(/\b(src|href)=(["'])([^"']*)\2/gi,(_all,a,q,u)=>{
   assert(u.startsWith(prefix));const file=u.slice(prefix.length);assert(Object.hasOwn(meta.assets,file));
   return a+'='+q+'./'+posix.relative(posix.dirname(d),file)+q;
  }));
  assert.equal(digest(src),meta.htmlSource[d],'Original entry differs: '+d);assert.equal(patchHtml(src,d,id,meta.assets),html);
 }
 return r;
}
// Import only a verified immutable generation. A stopped import may leave an unused complete asset set,
// never a changed active pointer. Source and destination do not need a shared filesystem.
export async function append(sourceStore,destination,id){
 sourceStore=resolve(sourceStore);destination=resolve(destination);assert(sourceStore!==destination);await audit(sourceStore,id);
 await mkdir(join(destination,'public',dir),{recursive:true});await mkdir(join(destination,'editions'),{recursive:true});
 const tmp=await mkdtemp(join(destination,'append-'));
 try{
  for(const [name,src,dst] of [['assets',assetSet(sourceStore,id),assetSet(destination,id)],['entry',edition(sourceStore,id),edition(destination,id)]]){
   const expected={};for(const p of await files(src)){const b=await bytes(src,p);await put(join(tmp,name),p,b);expected[p]=digest(b);}
   await install(join(tmp,name),dst,expected);
  }
 }finally{await rm(tmp,{recursive:true,force:true});}
 return audit(destination,id);
}
export async function activate(store,id,expected){
 const current=join(store,'current'),lock=join(store,'activation.lock');
 const ns=await audit(store,id);await mkdir(lock);let scratch;
 try{
  const old=await existing(current);if(old)assert(old.isSymbolicLink());
  const prior=old?await readlink(current):null;
  assert(expected==='none'||H64.test(expected));assert.equal(prior,expected==='none'?null:'editions/'+expected,'Active deployment changed; do not overwrite');
  scratch=join(store,'activate-'+randomUUID());await symlink('editions/'+id,scratch);await rename(scratch,current);
 }finally{if(scratch)await rm(scratch,{force:true});await rmdir(lock);}return ns;
}
// Compare actual HTTP bytes and cache policy, including lazy modules never requested by the landing page.
// Verify one stable epoch throughout, no cookies/retries/purge/service workers.
export async function verifyHTTP(origin,store,id,fetcher=fetch){
 const url=new URL(origin);assert(url.protocol==='https:'&&!url.username&&!url.password&&url.pathname==='/'&&!url.search&&!url.hash);
 const info=await audit(store,id),prefix='/'+dir+'/'+id+'/';
 const get=async(p,im)=>{const r=await fetcher(new URL(p,url),{redirect:'error',cache:'no-store',credentials:'omit'});assert.equal(r.status,200,p);const h=r.headers.get('cache-control')||'';assert(im?(/\bimmutable\b/i.test(h)&&Number(h.match(/\bmax-age=(\d+)/i)?.[1])>=31536000):(/\bno-cache\b/i.test(h)||/\bmax-age=0\b/i.test(h)),p+': '+h);return Buffer.from(await r.arrayBuffer());};
 const root=await get('/ne-build.json',false);assert.deepEqual(JSON.parse(root),info);const m=await get(info.manifest,true);assert.equal(digest(m),id);
 for(const [p,want] of Object.entries(JSON.parse(m).assets))assert.equal(digest(await get(prefix+p,true)),want,p);
 for(const d of docs)assert.equal(digest(await get(d==='index.html'?'/':'/play/013/',false)),info.entrySha256[d],d);
 assert.deepEqual(await get('/ne-build.json',false),root);return true;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [cmd,...args]=process.argv.slice(2);const fn={seal,audit,append,activate,verifyHTTP}[cmd];if(!fn)throw Error('seal INPUT STORE | audit STORE ID | append VERIFIED_ARTIFACT_STORE STORE ID | activate STORE ID EXPECTED_ID_OR_none | verifyHTTP HTTPS_ORIGIN STORE ID');const out=await fn(...args);console.log(typeof out==='string'?out:JSON.stringify(out));
}
