// In-game media bank shared by title/menu SFX and licensed song playback.
const url=new URL('./game-sfx/game-media.rsb',import.meta.url);
let pending;
export async function gameMedia(fetcher=globalThis.fetch){
 if(!pending)pending=(async()=>{
  const response=await fetcher(url,{credentials:'omit',signal:AbortSignal.timeout(18000)});
  if(!response.ok)throw Error('ゲーム音声を読み込めません。');
  const bytes=await response.arrayBuffer();if(bytes.byteLength!==12+48734+521143)throw Error('ゲーム音声のサイズが異なります。');
  const v=new DataView(bytes);if(v.getUint32(0)!==0x4e454d31||v.getUint32(4)!==48734||v.getUint32(8)!==521143)throw Error('不正なゲーム音声形式です。');
  return {effects:bytes.slice(12,12+48734),music:bytes.slice(12+48734)};
 })().catch(error=>{pending=undefined;throw error;});return pending;
}
