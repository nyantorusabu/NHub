const HUB_ORIGIN = 'https://game.nyaitter.jp';
const LIVE_API_ORIGIN = 'https://ne-api.nyaitter.jp';

export function apiTarget(path, pageOrigin = globalThis.location?.origin) {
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
