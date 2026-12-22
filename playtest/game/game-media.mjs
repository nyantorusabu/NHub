// This profile packages the game's original effects and licensed audio in its HTML
// document. There is no separate music download, fetch timeout or origin fallback.
const SFX=48734,MUSIC=521143,HEADER=12;
export function unpackGameMedia(text){
 if(typeof text!=='string'||text.length!==Math.ceil((HEADER+SFX+MUSIC)/3)*4)throw Error('ゲーム音声の長さが異なります。');
 const data=Uint8Array.from(atob(text),c=>c.charCodeAt(0)),v=new DataView(data.buffer);
 if(data.length!==HEADER+SFX+MUSIC||v.getUint32(0)!==0x4e454d31||v.getUint32(4)!==SFX||v.getUint32(8)!==MUSIC)throw Error('ゲーム音声の形式が異なります。');
 return {effects:data.buffer.slice(HEADER,HEADER+SFX),music:data.buffer.slice(HEADER+SFX)};
}
let bank;
export function gameMedia(){
 return bank??=Promise.resolve().then(()=>unpackGameMedia(globalThis.document?.getElementById('ne-game-media')?.textContent)).catch(e=>{bank=undefined;throw e;});
}
