export const HUB_ORIGIN = 'https://game.nyaitter.jp';
const LIVE_API_ORIGIN = 'https://ne-api.nyaitter.jp';
export const AUTH_START='/api/auth/nyaitter/start',AUTH_START_GAME='/api/auth/nyaitter/start-game',AUTH_LOGOUT='/api/auth/nyaitter/logout';

export function apiTarget(path, pageOrigin = globalThis.location?.origin) {
  throw Object.assign(new Error('Ne:Server is not connected in the static development build.'),{code:'API_NOT_CONNECTED'});
  if(path===AUTH_START||path===AUTH_START_GAME||path===AUTH_LOGOUT){
    if(pageOrigin!==HUB_ORIGIN)throw new TypeError('Nyaitter authorization requires the public game origin');
    return {url:LIVE_API_ORIGIN+path,credentials:'include',mode:'cors'};
  }
  if (typeof path !== 'string' || !/^\/api\/(?:hub|v1)(?:\/|\?|$)/.test(path) || /[\\\r\n#]/.test(path)) {
    throw new TypeError('Expected an application API path');
  }
  const url = new URL(path, LIVE_API_ORIGIN);
  if (url.origin !== LIVE_API_ORIGIN || !/^\/api\/(?:hub|v1)(?:\/|$)/.test(url.pathname)) {
    throw new TypeError('Unexpected application API path');
  }
  if (pageOrigin !== HUB_ORIGIN) return {url: url.pathname + url.search, credentials:'same-origin', mode:'same-origin'};
  return {url: url.href, credentials:'include', mode:'cors'};
}
