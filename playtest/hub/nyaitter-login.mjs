import {HUB_ORIGIN,AUTH_START,AUTH_START_GAME,AUTH_LOGOUT} from './api-origin.mjs';
import {ApiError,SESSION,read} from './ui-api.mjs';
import {CONSENT_BASE} from './nyaitter-consent.mjs';

export function configureConsentBase(base){
 if(typeof base!=='string'||base.length>256)throw new TypeError('An exact HTTPS Nyaitter consent base is required');
 const url=new URL(base);
 if(base!==url.href||url.protocol!=='https:'||url.port||url.username||url.password||url.search||url.hash||
    !['nyaitter.jp','api.nyaitter.jp'].includes(url.hostname)||!url.pathname.endsWith('/')){
  throw new TypeError('An exact HTTPS Nyaitter consent base is required');
 }
 return base;
}

export function approvedConsent(raw,base=CONSENT_BASE){
 const expected=configureConsentBase(base),fixed=typeof raw==='string'&&raw.startsWith(expected)?raw.slice(expected.length):'';
 if(fixed.length!=="#nyaitter-auth?request_id=req_".length+48||!/^#nyaitter-auth\?request_id=req_[a-f0-9]{48}$/.test(fixed))throw new ApiError(502,'BAD_AUTH_REDIRECT');
 return expected+fixed;
}

export const loginEnabled=(origin=globalThis.location?.origin,base=CONSENT_BASE)=>{
 if(origin!==HUB_ORIGIN)return false;
 try{configureConsentBase(base);return true;}catch{return false;}
};
export async function readSession(signal){
 const response=await read(SESSION,{cache:'no-store',signal});
 const user=response?.user;
 if(user===null)return null;
 if(typeof user?.id!=='string'||!user.id||typeof user.displayName!=='string'||!user.displayName.trim()||user.displayName.length>128){
  throw new ApiError(502,'BAD_RESPONSE');
 }
 return user;
}
function ensureLive(){
 if(!loginEnabled())throw new ApiError(503,'AUTH_UNAVAILABLE');
}
export async function startLogin(signal,surface='hub'){
 ensureLive();
 if(surface!=='hub'&&surface!=='game')throw new TypeError('Unknown authorization surface');
 const data=await read(surface==='game'?AUTH_START_GAME:AUTH_START,{method:'POST',cache:'no-store',referrerPolicy:'no-referrer',signal});
 return approvedConsent(data?.authUrl);
}
export async function logout(signal){
 ensureLive();
 const answer=await read(AUTH_LOGOUT,{method:'POST',cache:'no-store',referrerPolicy:'no-referrer',signal});
 if(answer?.ok!==true||await readSession(signal)!==null)throw new ApiError(502,'LOGOUT_NOT_CONFIRMED');
}
