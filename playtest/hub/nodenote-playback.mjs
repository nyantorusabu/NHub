import {ndntGameHref,ndntReleasePaths} from './ndnt-launch.mjs';
// An explicit user activation is the only way to contact YouTube. The API
// authenticates the published revision; the browser never receives a player URL.
const isVideoId=id=>typeof id==='string'&&id.length===11&&/^[A-Za-z0-9_-]{11}$/.test(id);
const watchOrigins=new Set(['https://www.youtube.com','https://youtube.com','https://m.youtube.com']);

// null = blank (no override); an invalid nonblank value throws. Only the
// canonical ID is submitted, never a client-provided media/import URL.
export function youtubeInput(raw){
 const input=String(raw??'').trim();
 if(!input)return null;
 if(isVideoId(input))return input;
 let url;
 try{url=new URL(input);}catch{}
 let id=null;
 if(url?.protocol==='https:'&&!url.username&&!url.password){
  if(watchOrigins.has(url.origin)&&url.pathname==='/watch'&&url.searchParams.getAll('v').length===1)id=url.searchParams.get('v');
  else if(url.origin==='https://youtu.be')id=url.pathname.slice(1);
 }
 if(isVideoId(id))return id;
 throw new TypeError('YouTube の動画IDまたは正式な動画URLを入力してください。');
}

function youtubeWatch(id){
 return isVideoId(id)?'https://www.youtube.com/watch?v='+encodeURIComponent(id):null;
}

export function nodenoteActions(item){
 if(item?.kind!=='map'||item.format!=='ndnt'||item.status!=='published')return null;
 const state=item.nodenotePlayback??
  (item.nodenote?.bundleVersion===1?{youtubeVideoId:item.nodenote.youtubeVideoId,youtubeStatus:'available'}:null);
 const status=state?.youtubeStatus;
 const watchUrl=status==='available'?youtubeWatch(state.youtubeVideoId):null;
 const youtubeNote=watchUrl?'この版の YouTube 動画を新しいタブで開きます。NODENOTE 拡張機能でプレイしてください。':
  status==='unavailable'||status==='available'?'この版について確認済みの YouTube 動画がありません。':
  'この版の YouTube 動画情報はまだ利用できません。';
 // Construct our own exact origin and revision; do not navigate to an API or caller URL.
 const game=state?.neLaser,release=ndntReleasePaths(item.id,item.version);
 const gameUrl=release&&game?.status==='available'&&game.bundleVersion===1&&game.importUrl===release.file&&
  typeof game.bundleDigest==='string'&&/^[a-f0-9]{64}$/.test(game.bundleDigest)&&watchUrl?
  ndntGameHref(release.id,release.version):null;
 const neLaserNote=gameUrl?'同梱された音源とこの版の譜面を読み込み、難易度選択を開きます。':
  state?.neLaser?.status==='audio_pending'?'この版の音源は準備中です。':
  state?.neLaser?.status==='unavailable'?'この版は Ne:Laser からまだプレイできません。':
  'この版を Ne:Laser で開く機能はまだ接続されていません。';
 return {watchUrl,youtubeNote,gameUrl,neLaserNote};
}
