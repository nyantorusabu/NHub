import {unpackGameMedia,gameMedia} from '../../playtest/game/game-media.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
const b=Buffer.alloc(569889);b.write('NEM1');b.writeUInt32BE(48734,4);b.writeUInt32BE(521143,8);
test('in-game effects and recording come from the document without a network request',async()=>{
 const old=globalThis.fetch;try{
 globalThis.fetch=()=>{throw Error('Unexpected media request')};globalThis.document={getElementById:id=>{assert.equal(id,'ne-game-media');return {textContent:b.toString('base64')};}};
 const x=await gameMedia();assert.equal(x.effects.byteLength,48734);assert.equal(x.music.byteLength,521143);
 }finally{delete globalThis.document;globalThis.fetch=old;}
});
test('truncated or invalid bank is not playable',()=>{
 assert.throws(()=>unpackGameMedia('a'));const bad=Buffer.from(b);bad[3]=0;assert.throws(()=>unpackGameMedia(bad.toString('base64')));
});
