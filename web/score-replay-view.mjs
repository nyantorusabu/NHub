import {fmt,timeCode} from './ui-api.mjs';
import {NOTE_REPLAY_JUDGE_VERSION} from './replay.mjs';

function upper(arr,n){
 let a=0,b=arr.length;
 while(a<b){const m=(a+b)>>>1;if(arr[m]<=n)a=m+1;else b=m;}
 return a-1;
}

// Make only viewer positions nondecreasing. Keep the source clock and every
// input row in original order: next/previous can inspect equal/reversed times.
export function inputTimeline(frames){
 const timestamps=new Float64Array(frames.length),taps=[[],[],[],[]],exactAt=[],exactRows=[],total=[0];
 for(let i=0;i<frames.length;i++){
  if(i>0)timestamps[i]=Math.max(timestamps[i-1],frames[i][0]-frames[0][0]);
  for(let lane=0;lane<4;lane++)if(frames[i][2]&(1<<lane))taps[lane].push(timestamps[i]);
  if(frames[i][3]?.length){exactAt.push(timestamps[i]);exactRows.push(frames[i][3]);total.push(total.at(-1)+frames[i][3].length);}
 }
 return {
  timestamps,end:timestamps.at(-1),laneCount:taps.reduce((n,a)=>n+a.length,0),
  indexAt:position=>Math.max(0,upper(timestamps,position)),
  recentNoteInputs(position){
   const first=upper(exactAt,position-120)+1,last=upper(exactAt,position)+1,ids=[];
   // Feedback is bounded. Exact frames, including same-time rows, are still
   // inspected independently with Previous/Next.
   for(let i=first;i<last&&ids.length<12;i++)ids.push(...exactRows[i].slice(0,12-ids.length));
   return {ids,count:total[last]-total[first]};
  },
  laneLights(position,frame){
   return taps.map((times,lane)=>{
    const k=upper(times,position);
    return Boolean(frame[1]&(1<<lane)||frame[2]&(1<<lane)||(k>=0&&position-times[k]<65));
   });
  },
 };
}

const exactMarkup='<fieldset class="replay-inputs"><legend>このフレームの入力 ID</legend><dl class="facts"><dt>ノートを押した</dt><dd data-note>なし</dd><dt>ロングを保持</dt><dd data-hold>なし</dd></dl><p class="quiet"><span data-sample></span> ・ <span data-source-time></span></p><p class="quiet" data-recent hidden>直近120 msのノート入力：<span></span></p><div class="score-modes"><button type="button" class="btn" data-earlier>前のフレーム</button><button type="button" class="btn" data-later>次のフレーム</button></div></fieldset>';

export function showInputReplay(box,replay,{alive=()=>true}={}){
 const {frames,result,pauses}=replay,note=replay.judgeVersion===NOTE_REPLAY_JUDGE_VERSION;
 const timeline=inputTimeline(frames),end=timeline.end;
 box.setAttribute('aria-busy','false');
 box.innerHTML='<div class="panel detail"><div class="sectionhead"><h2></h2><span class="badge"></span></div><p><span class="amount"></span><span data-score-just></span></p><div class="lanegrid">'+['1','2','3','4'].map(n=>'<span class="lane">'+n+'</span>').join('')+'</div>'+ (note?exactMarkup:'')+
  '<div class="transport"><button type="button" class="btn primary" id="play">再生</button><input id="seek" aria-label="再生位置" type="range" min="0" step="any" value="0"><span class="clock"><span id="clock">0:00</span> / <span data-total></span></span></div><p class="quiet" data-explainer></p><p class="quiet" data-counts></p><div data-overview></div></div>';
 const $=s=>box.querySelector(s),button=$('#play'),seek=$('#seek'),clock=$('#clock'),laneGrid=$('.lanegrid'),lanes=[...box.querySelectorAll('.lane')],doc=box.ownerDocument;
 const recent=$('[data-recent]'),recentValue=recent?.querySelector('span');
 const nodeIds=$('[data-note]'),holdIds=$('[data-hold]'),sample=$('[data-sample]'),sourceTime=$('[data-source-time]'),earlier=$('[data-earlier]'),later=$('[data-later]');
 $('h2').textContent=note?'ノート方式の入力記録':'4レーンの入力記録';
 $('.badge').textContent=result.rank;$('.amount').textContent=fmt(result.score);
 $('[data-score-just]').textContent=' 点　・　Just '+(result.justPercent===null?'—':result.justPercent.toFixed(2)+'%');
 laneGrid.setAttribute('aria-label',note?'レーンへの入力（ノートとロングの入力IDとは別）':'記録されたレーン入力');
 if(note){
  $('[data-explainer]').textContent='このビューは入力記録のみ。譜面の位置、指の座標、曲や演出は再生しません。上段はレーンへの入力だけです。ノートとロングは記録されたIDを表示します。';
  const noteCount=frames.reduce((n,row)=>n+(row[3]?.length??0),0);
  $('[data-counts]').textContent=fmt(noteCount)+' ノート入力 ・ '+fmt(timeline.laneCount)+' レーン入力 ・ 一時停止 '+fmt(pauses.length)+' 回';
 }else{
  $('[data-explainer]').textContent='青は押したレーン。記録順に再生します。ここでは楽曲や譜面の演出は再生しません。';
  $('[data-counts]').textContent=fmt(timeline.laneCount)+' タップ ・ 一時停止 '+fmt(pauses.length)+' 回';
 }
 seek.max=String(end); $('[data-total]').textContent=timeCode(end);
 let pos=0,last=0,raf=0,playing=false,index=0,shown=-1;
 const idText=ids=>ids?.length?ids.map(id=>'#'+id).join('、'):'なし';
 const start=()=>{playing=true;button.textContent='一時停止';last=performance.now();raf=requestAnimationFrame(tick);};
 function draw(){
  if(note){
   recent.hidden=!playing;
   if(playing){const {ids,count}=timeline.recentNoteInputs(pos),v=idText(ids)+(count>ids.length?'（ほか '+fmt(count-ids.length)+' 件）':'');
    if(recentValue.textContent!==v)recentValue.textContent=v;}
  }
  const frame=frames[index],lights=note?lanes.map((_,i)=>Boolean((frame[1]|frame[2])&(1<<i))):timeline.laneLights(pos,frame);
  for(let i=0;i<lanes.length;i++)lanes[i].classList.toggle('on',lights[i]);
  if(note&&shown!==index){
   nodeIds.textContent=idText(frame[3]);holdIds.textContent=idText(frame[4]);
   sample.textContent='フレーム '+fmt(index+1)+' / '+fmt(frames.length);
   sourceTime.textContent='記録時刻 '+String(frame[0])+' ms';
   earlier.disabled=index===0;later.disabled=index===frames.length-1;
   shown=index;
  }
  seek.value=String(pos);seek.setAttribute('aria-valuetext',timeCode(pos));clock.textContent=timeCode(pos);
 }
 function stop(){playing=false;if(recent)recent.hidden=true;cancelAnimationFrame(raf);button.textContent=pos>=end&&end>0?'もう一度再生':'再生';}
 function tick(now){
  if(!playing||!alive())return;
  pos=Math.min(end,pos+(now-last));last=now;index=timeline.indexAt(pos);draw();
  if(pos>=end)stop();else raf=requestAnimationFrame(tick);
 }
 button.onclick=()=>{if(playing){stop();return;}if(pos>=end){pos=0;index=0;}draw();start();};
 button.disabled=seek.disabled=end===0;
 seek.oninput=()=>{pos=Number(seek.value);index=timeline.indexAt(pos);last=performance.now();draw();if(!playing)stop();};
 const step=amount=>{
  if(playing)stop();index=Math.max(0,Math.min(frames.length-1,index+amount));pos=timeline.timestamps[index];draw();stop();
 };
 if(note){earlier.onclick=()=>step(-1);later.onclick=()=>step(1);}
 const hidden=()=>{if(doc.hidden)stop();};
 doc.addEventListener('visibilitychange',hidden);draw();
 return {overview:$('[data-overview]'),dispose(){stop();doc.removeEventListener('visibilitychange',hidden);}};
}
