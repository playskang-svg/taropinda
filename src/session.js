// 서명 토큰·쿠키·현재 사용자 (사주 src/worker.js:196-231에서 이식)
import crypto from 'node:crypto';
import { BRAND } from './brand.js';

const hmac = (secret, s) => crypto.createHmac('sha256', secret).update(s).digest('base64url');

export const sign = (secret, obj) => {
  const p = Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${p}.${hmac(secret, p)}`;
};

export function verify(secret, token) {
  if (!secret || typeof token !== 'string' || !token.includes('.')) return null;
  const [p, s] = token.split('.');
  const good = hmac(secret, p);
  const got = Buffer.from(s), want = Buffer.from(good);   // 글자 수가 같아도 바이트 수가 다르면 timingSafeEqual이 던진다
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  try {
    const o = JSON.parse(Buffer.from(p, 'base64url'));
    return o.exp && o.exp < Date.now() ? null : o;
  } catch { return null; }
}

export const readCookies = (req) => Object.fromEntries((req.headers.get('cookie') || '').split(';').filter(s => s.includes('=')).map(x => {
  const i = x.indexOf('=');
  const v = x.slice(i + 1).trim();
  // 상위 도메인(.pinda.kr)의 다른 사이트 쿠키가 깨져 있어도 요청 전체가 죽지 않게
  try { return [x.slice(0, i).trim(), decodeURIComponent(v)]; } catch { return [x.slice(0, i).trim(), v]; }
}));

export const setCookie = (name, val, maxAgeSec, secure) =>
  `${name}=${encodeURIComponent(val)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure ? '; Secure' : ''}`;

// 운영자 본인 방문은 집계에서 뺀다: 관리자 로그인 때 심는 owner·admin 쿠키 또는 개발 계정(DEV_USER_IDS)
export function isOwner(c, req, me) {
  const k = readCookies(req);
  return !!(verify(c.secret, k[BRAND.cookies.owner])?.owner || verify(c.secret, k[BRAND.cookies.admin])?.admin
    || (me && c.devIds.includes(me.id)));
}

export async function currentUser(c, db, req) {
  const s = verify(c.secret, readCookies(req)[BRAND.cookies.session]);
  if (!s?.uid) return null;
  const row = await db.prepare('SELECT data FROM users WHERE id = ?').bind(s.uid).first();
  return row ? JSON.parse(row.data) : null;
}
