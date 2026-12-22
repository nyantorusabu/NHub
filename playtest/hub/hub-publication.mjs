// One credentialed submission client shared by Hub uploader and the mounted game.
// Endpoint, session identity and receipt are never selected by the uploaded file.
import {apiTarget} from './api-origin.mjs';
import {versionOk} from './versions.mjs';

export const PUBLICATION_FORMATS=Object.freeze({map:Object.freeze(['rlmap','rlpack','ndnt']),plugin:Object.freeze(['js'])});
const allowedId=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const usableUser=u=>typeof u?.id==='string'&&u.id.length>0&&u.id.length<=256&&typeof u.displayName==='string'&&u.displayName.trim();
const limits={title:160,version:64,description:2000,license:250};
const maxBytes=10_000_000;
export class PublicationError extends Error{
 constructor(status,code,message){super(message);this.status=status;this.code=code;}
}
const noAccount=()=>new PublicationError(401,'SIGNED_OUT','Nyaitterアカウントでログインしてください。');
const accountChanged=()=>new PublicationError(409,'ACCOUNT_CHANGED','アカウントが変わりました。投稿内容を確認し直してください。');
const invalid=()=>new PublicationError(422,'INVALID_FILE','対応する形式、内容、権利と空き容量を確認してください。');
const unclear=()=>new PublicationError(502,'RECEIPT_UNCONFIRMED','提出結果を確認できません。二重投稿を避けるため、Ne:Hubで作品を確認してください。');
const storageOK=x=>['availableBytes','maxFileBytes','mapMaxBytes'].every(k=>Number.isSafeInteger(x?.[k])&&x[k]>=0)&&x.mapMaxBytes===maxBytes;
const field=(raw,k)=>{
 if(typeof raw!=='string'||raw.length>limits[k]||k!=='description'&&!raw.trim()||/[\x00-\x08\x0b-\x1f\x7f]/.test(raw))throw invalid();
 return raw.trim();
};
export function createHubPublication({location=globalThis.location,send=globalThis.fetch}={}){
 const read=async(path,init={})=>{
  const {url,credentials,mode}=apiTarget(path,location?.origin);
  const resp=await send(url,{...init,credentials,mode,cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',headers:{accept:'application/json'}});
  if(!resp.headers.get('content-type')?.startsWith('application/json'))throw unclear();
  let value;try{value=await resp.json();}catch{throw unclear();}
  if(!resp.ok){
   const code=value?.error?.code;
   if(code==='ACCOUNT_CHANGED')throw accountChanged();
   throw new PublicationError(resp.status,code??'INTERNAL',typeof value?.error?.message==='string'?value.error.message:'提出できませんでした。');
  }
  return {status:resp.status,value};
 };
 const session=async signal=>{
  const {value:{user}}=await read('/api/hub/session',{signal});
  if(!user)throw noAccount();if(!usableUser(user))throw unclear();
  return user;
 };
 const storage=async signal=>{
  const {value}=await read('/api/hub/storage',{signal});
  if(!storageOK(value))throw unclear();
  return value;
 };
 return Object.freeze({
  async inspect(signal){
   const user=await session(signal),quota=await storage(signal),same=await session(signal);
   if(same.id!==user.id)throw accountChanged();
   return {user,quota,max:Math.min(quota.availableBytes,quota.maxFileBytes,quota.mapMaxBytes)};
  },
  async submit(file,{kind,title,version,description='',license,rightsConfirmed,expectedAccount,quota,workId,baseVersion,videoId,signal}={}){
   const owned=Object.hasOwn(PUBLICATION_FORMATS,kind),ext=file?.name?.split('.').at(-1)?.toLowerCase();
   const revising=workId!==undefined;
   if(!owned||!(file instanceof File)||!file.size||!PUBLICATION_FORMATS[kind].includes(ext)||rightsConfirmed!==true||!storageOK(quota)||
     typeof expectedAccount!=='string'||!expectedAccount||!versionOk(version)||
     revising&&(!allowedId(workId)||!versionOk(baseVersion)||baseVersion===version)||!revising&&baseVersion!==undefined||
     (ext==='ndnt'?typeof videoId!=='string'||!/^[-_A-Za-z0-9]{11}$/.test(videoId):videoId!=null))throw invalid();
   if(file.size>Math.min(quota.maxFileBytes,revising?Infinity:quota.availableBytes,kind==='map'&&ext!=='rlpack'?quota.mapMaxBytes:Infinity))throw invalid();
   const form=new FormData();
   for(const [k,v] of Object.entries({title,version,description,license}))form.set(k,field(v,k));
   form.set('kind',kind);form.set('rightsConfirmed','true');form.set('file',file);form.set('expectedAccount',expectedAccount);
   if(revising)form.set('baseVersion',baseVersion);if(videoId)form.set('youtubeVideoId',videoId);
   const now=await session(signal);if(now.id!==expectedAccount)throw accountChanged();
   let answer;try{
    answer=await read('/api/hub/catalog'+(revising?'/'+workId+'/versions':''),{method:'POST',body:form,signal});
   }catch(e){if(e instanceof PublicationError)throw e;throw unclear();}
   const item=answer.value?.item;
   if(answer.status!==201||!allowedId(item?.id)||revising&&item.id!==workId||item.status!=='pending'||item.kind!==kind||
      item.format!==ext||item.version!==version.trim())throw unclear();
   return item;
  },
 });
}
