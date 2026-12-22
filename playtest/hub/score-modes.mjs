import {REPLAY_JUDGE_VERSION as LANE,NOTE_REPLAY_JUDGE_VERSION as NOTE} from './replay.mjs';

export const defaultScoreMode=LANE;
export const noteScoreMode=NOTE;
export function scoreModeFromQuery(params){
 const values=params.getAll('judge');
 if(!values.length)return LANE;
 if(values.length===1&&values[0]==='note')return NOTE;
 if(values.length===1&&values[0]==='lane')return LANE;
 return null;
}
export const scoreBoardPath=(id,mode)=>'#/scores/board/'+encodeURIComponent(String(id))+(mode===NOTE?'?judge=note':'');
export const scoreModeTitle=mode=>mode===NOTE?'ノート':'レーン';
export function showScoreModes(nav,id,selected,modes){
 const ready=modes?.includes(NOTE)===true;
 nav.hidden=!ready;
 if(!ready)return;
 const anchors=[LANE,NOTE].map(mode=>{
  const a=nav.ownerDocument.createElement('a');
  a.href=scoreBoardPath(id,mode);a.className='btn';a.textContent=scoreModeTitle(mode);
  if(mode===selected){a.classList.add('primary');a.setAttribute('aria-current','page');}
  return a;
 });
 nav.replaceChildren(...anchors);
}
