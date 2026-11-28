// /my 내 풀이: 로그인했으면 결제된 내 주문(테스트 주문은 운영자에게만), 아니면 로그인 버튼 + 이 기기에서 연 풀이(my-client.js).
import { BRAND } from '../brand.js';
import { orderStore, orderKey } from '../orders.js';
import { currentUser, isOwner } from '../session.js';
import { genreById } from '../../public/js/taro/genres.js';
import { teacherOfGenre } from '../../public/js/taro/teachers.js';
import { esc, page, html } from './shell.js';
import { readingUrl } from '../pay.js';

const day = iso => String(iso || '').slice(0, 10).replace(/-/g, '.');

async function rows(c, db, me, owner) {
  const orders = (await orderStore(db).byUser(me.id)).filter(o => o.state === 'paid' && (!o.test || owner));
  return Promise.all(orders.map(async o => {
    const d = await db.prepare('SELECT genre FROM draws WHERE id = ?').bind(o.data.drawId || '').first();
    const g = d && genreById(d.genre), t = d && teacherOfGenre(d.genre);
    return `<li><a class="my-item" href="${esc(readingUrl(o.id, orderKey(c.secret, o.id)))}"><b>${esc(g ? `${g.label} 풀이` : '타로 풀이')}</b>
<span>${esc(t ? `${t.name} 선생님` : '')} · ${esc(day(o.paidAt || o.createdAt))}${o.test ? ' · 테스트' : ''}</span><em>다시 보기 →</em></a></li>`;
  }));
}

export async function handleMy(req, url, c, env) {
  if (req.method !== 'GET' || url.pathname.replace(/\/$/, '') !== '/my') return null;
  const me = c.secret ? await currentUser(c, env.DB, req).catch(() => null) : null;
  let body;
  if (me) {
    const list = await rows(c, env.DB, me, isOwner(c, req, me));
    body = `<h1>내 풀이</h1>${list.length ? `<ul class="my-list">${list.join('')}</ul>` : '<p class="lead">아직 결제한 풀이가 없어요.</p>'}`;
  } else {
    const back = encodeURIComponent('/my');
    body = `<h1>내 풀이</h1><p class="lead">로그인하면 결제한 풀이를 어느 기기에서든 다시 볼 수 있어요.</p>
<p class="my-login"><a class="btn" href="/api/auth/kakao/start?returnTo=${back}">카카오로 로그인</a> <a class="btn-ghost" href="/api/auth/google/start?returnTo=${back}">구글로 로그인</a></p>
<section data-local-orders hidden><h2>이 기기에서 연 풀이</h2><ul class="my-list"></ul></section>
<script type="module" src="/js/taro/my-client.js"></script>`;
  }
  const res = page({ title: `내 풀이 | ${BRAND.name}`, noindex: true, body: `<main class="wrap">${body}<p><a href="/">카드 뽑으러 가기</a></p></main>` });
  return html(res, 200, { 'cache-control': 'no-store' });
}
