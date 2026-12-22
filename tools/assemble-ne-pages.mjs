import {gameWasmDigest} from './pages-game-wasm.mjs';
import { configureConsentBase } from '../web/nyaitter-login.mjs';
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';

const consentBase=process.env.NE_NYAITTER_CONSENT_BASE?configureConsentBase(process.env.NE_NYAITTER_CONSENT_BASE):null;
const [hubArg,gameArg,outArg,commit,gameCommit] = process.argv.slice(2);
if (!hubArg || !gameArg || !outArg || !/^[a-f0-9]{40}$/.test(commit ?? '') || (gameCommit !== undefined && !/^[a-f0-9]{40}$/.test(gameCommit))) {
  throw new Error('Usage: assemble-ne-pages.mjs HUB_DIR GAME_DIR NEW_OUTPUT_DIR FULL_COMMIT_SHA [GAME_COMMIT_SHA]');
}
const [hub,game,out]=[hubArg,gameArg,outArg].map(p=>resolve(p));
if ([hub,game].some(p=>p===out || out.startsWith(p+sep) || p.startsWith(out+sep))) throw new Error('Overlapping sources and destination');
const scopes=[
  {src:hub, dest:out, required:['index.html','hub.css','hub.mjs']},
  {src:game, dest:join(out,'play','013'), required:['index.html','app.mjs','style.css','rustlaser.wasm','api/original-catalogue']},
];
const reserved=new Set(['.git','.github','.openai','.DS_Store','CNAME','.nojekyll','ne-build.json','node_modules','server','tests']);
async function scan(root,dir=root) {
  const files=[];
  for (const e of await readdir(dir,{withFileTypes:true})) {
    const path=join(dir,e.name), rel=relative(root,path);
    if (reserved.has(e.name)||e.name.startsWith('.')||e.isSymbolicLink()||(!e.isDirectory()&&!e.isFile())) throw new Error('Unsafe static entry: '+rel);
    if (e.isDirectory()) files.push(...await scan(root,path));
    else files.push(rel);
  }
  return files;
}
const inputs=[];
for (const {src,required} of scopes) {
  const files=new Set(await scan(src));
  for (const file of required) {
    if (!files.has(file)||!(await stat(join(src,file))).size) throw new Error('Missing or empty static input: '+file);
  }
  inputs.push(files);
}
if ([...inputs[0]].some(s=>s==='play'||s.startsWith('play'+sep))) throw new Error('Hub source overlaps game output');
await mkdir(out);
for (const {src,dest} of scopes) {
  await mkdir(dest,{recursive:true});
  // Only the old 013 origin can export its browser storage. Leave its
  // standalone migration page in NLaser's build, outside the Hub mount.
  await cp(src,dest,{recursive:true,force:true,dereference:false,
    filter:path=>src!==game||path!==join(game,'migration')});
}
if(inputs[0].has('nyaitter-consent.mjs')){
  await writeFile(join(out,'nyaitter-consent.mjs'),'export const CONSENT_BASE = '+JSON.stringify(consentBase)+';\n');
} else if(consentBase) throw new Error('Publishing auth requires the Hub consent module');
await writeFile(join(out,'.nojekyll'),'');
await writeFile(join(out,'CNAME'),'game.nyaitter.jp\n');
const wasm=await readFile(join(out,'play','013','rustlaser.wasm'));
const gameWasmSha256=gameWasmDigest(wasm);
await writeFile(join(out,'ne-build.json'),JSON.stringify({commit,hub:'/',game:'/play/013/',gameWasmSha256,...(gameCommit?{gameCommit}:{})})+'\n');
