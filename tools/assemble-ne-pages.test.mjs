import {gameWasmDigest} from './pages-game-wasm.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,symlink,rm} from 'node:fs/promises';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {test} from 'node:test';
const run=promisify(execFile);
const assembler=new URL('./assemble-ne-pages.mjs',import.meta.url).pathname;
const sha='a'.repeat(40);
async function fixture(t){
 const dir=await mkdtemp(join(tmpdir(),'ne-pages-fixture-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const hub=join(dir,'hub'),game=join(dir,'game'),out=join(dir,'out');
 await mkdir(hub);await mkdir(join(game,'api'),{recursive:true});
 for(const name of ['index.html','hub.css','hub.mjs'])await writeFile(join(hub,name),name);
 for(const name of ['index.html','app.mjs','style.css','api/original-catalogue'])await writeFile(join(game,name),name);
 await writeFile(join(game,'rustlaser.wasm'),Buffer.from([0,97,115,109,1,0,0,0]));
 return {hub,game,out};
}
test('clean static inputs produce a new, exact tree with only the new root CNAME',async t=>{
 const f=await fixture(t);await run(process.execPath,[assembler,f.hub,f.game,f.out,sha]);
 assert.equal(await readFile(join(f.out,'CNAME'),'utf8'),'game.nyaitter.jp\n');
 assert.equal(await readFile(join(f.out,'index.html'),'utf8'),'index.html');
 assert.equal(await readFile(join(f.out,'play/013/app.mjs'),'utf8'),'app.mjs');
 assert.deepEqual(JSON.parse(await readFile(join(f.out,'ne-build.json'),'utf8')),{commit:sha,hub:'/',game:'/play/013/',gameWasmSha256:gameWasmDigest(Uint8Array.from([0,97,115,109,1,0,0,0]))});
 await assert.rejects(run(process.execPath,[assembler,f.hub,f.game,f.out,sha]),/EEXIST/);
});
test('publish excludes worker files and symlinked provenance',async t=>{
 const f=await fixture(t);const args=[assembler,f.hub,f.game,f.out,sha];
 await symlink(join(f.hub,'hub.mjs'),join(f.game,'device.mjs'));
 await assert.rejects(run(process.execPath,args),/Unsafe static entry/);
 await rm(join(f.game,'device.mjs'));
 await mkdir(join(f.game,'server'));
 await assert.rejects(run(process.execPath,args),/Unsafe static entry/);
});
test('Hub cannot preoccupy the nested game path',async t=>{
 const f=await fixture(t);await mkdir(join(f.hub,'play'),{recursive:true});
 await writeFile(join(f.hub,'play','index.html'),'wrong');
 await assert.rejects(run(process.execPath,[assembler,f.hub,f.game,f.out,sha]),/overlaps game output/);
});

test('the old-origin export stays in the game input and out of the Hub mount',async t=>{
 const f=await fixture(t);
 const file=join(f.game,'migration','index.html');
 await mkdir(join(f.game,'migration'));
 await writeFile(file,'legacy export');
 await writeFile(join(f.game,'profile-migration.mjs'),'current importer');
 await run(process.execPath,[assembler,f.hub,f.game,f.out,sha]);
 assert.equal(await readFile(file,'utf8'),'legacy export');
 await assert.rejects(readFile(join(f.out,'play/013/migration/index.html')),{code:'ENOENT'});
 assert.equal(await readFile(join(f.out,'play/013/profile-migration.mjs'),'utf8'),'current importer');
});

test('combined artifact records verified immutable game source separately',async t=>{
 const f=await fixture(t), gameCommit='b'.repeat(40);
 await assert.rejects(run(process.execPath,[assembler,f.hub,f.game,f.out,sha,'main']),/Usage/);
 await run(process.execPath,[assembler,f.hub,f.game,f.out,sha,gameCommit]);
 assert.equal(JSON.parse(await readFile(join(f.out,'ne-build.json'),'utf8')).gameCommit,gameCommit);
});
