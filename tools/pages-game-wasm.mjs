import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
export const validGameWasmDigest=sha=>typeof sha==='string'&&/^[0-9a-f]{64}$/.test(sha);
export function gameWasmDigest(bytes){
 if(!WebAssembly.validate(bytes))throw Error('Invalid game WASM');
 return createHash('sha256').update(new Uint8Array(bytes.buffer??bytes,bytes.byteOffset??0,bytes.byteLength)).digest('hex');
}
export function verifyJudgeBytes(bytes,reviewed,attested=reviewed){
 if(!validGameWasmDigest(reviewed)||!validGameWasmDigest(attested)||reviewed!==attested)
  throw Error('Reviewed game and attested Ne:Server judge digests must match');
 const digest=gameWasmDigest(bytes);
 if(digest!==reviewed)throw Error('Game WASM does not match the reviewed judge bytes');
 return digest;
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const [, ,file,pin,attestation]=process.argv;
 if(!attestation)throw Error('Missing explicit Ne:Server judge attestation');
 verifyJudgeBytes(await readFile(file),pin,attestation);
 console.log('Exact assembled WASM matches the pinned game and attested Ne:Server judge.');
}
