// 뽑기 API: 섞기는 서버가 정해 D1 draws 에 남기고, 고르기는 한 번만 받는다.
// 그래서 무료로 본 카드와 결제 뒤 상세 풀이의 카드가 늘 같다.
import crypto from 'node:crypto';
import { json } from './http.js';
import { planById } from './brand.js';
import { currentUser, isOwner } from './session.js';
import { makeDraw } from '../public/js/taro/draw.js';
import { genreById } from '../public/js/taro/genres.js';
import { freeReading, paidReading } from './reading/build.js';
import { aiSummary } from './reading/summary.js';
import CARD_LIB from './reading/cards.gen.js';

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const newDrawId = () => 'D' + Array.from(crypto.randomBytes(21), x => ABC[x % ABC.length]).join('');
const DRAW_ID = '(D[A-Za-z0-9]{21})';
const DECK = 'night-gold';
const Q_MAX = 500;

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

async function body(req) {
  try { return JSON.parse((await req.text()).slice(0, 4000)); } catch { return null; }
}

const fromRow = r => r && ({
  id: r.id, genre: r.genre, deck: r.deck, picks: r.picks ? JSON.parse(r.picks) : null,
  question: r.question || '', userId: r.user_id, createdAt: r.created_at, data: JSON.parse(r.data),
});
export const loadDraw = async (db, id) => fromRow(await db.prepare('SELECT * FROM draws WHERE id = ?').bind(id).first());
const load = loadDraw;

// AI 총평을 붙인 유료 풀이. 성공한 총평만 draws.data.ai 에 저장하고, 실패하면 규칙 총평으로 열어 다음에 다시 시도한다.
export async function fullReading(env, db, draw, { lib = CARD_LIB, fetchFn = fetch } = {}) {
  const args = { genre: draw.genre, picks: draw.picks, question: draw.question };
  const ai = draw.data.ai ? { source: 'ai', paragraphs: draw.data.ai } : await aiSummary(env, lib, args, { fetchFn });
  if (ai.source === 'ai' && !draw.data.ai) {
    draw.data = { ...draw.data, ai: ai.paragraphs };
    await db.prepare('UPDATE draws SET data = ? WHERE id = ?').bind(JSON.stringify(draw.data), draw.id).run();
  }
  const paid = paidReading(lib, args);
  paid.chapters.find(ch => ch.id === 'summary').paragraphs = ai.paragraphs;
  return { paid, ai };
}

// 고른 자리 번호 검사: 정수, 0~77, 겹침 없음, 개수 = 장 수
function validPicks(picks, need, size) {
  return Array.isArray(picks) && picks.length === need && new Set(picks).size === need
    && picks.every(i => Number.isInteger(i) && i >= 0 && i < size);
}

function previewHtml(paid, ai) {
  const chapters = paid.chapters.map(ch => `<section><h2>${esc(ch.title)}</h2>${ch.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}</section>`).join('');
  const note = ai.source === 'ai' ? 'AI 총평' : `규칙 총평(${esc(ai.error || '')})`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(paid.title)} 미리보기</title>
<style>body{margin:0;background:#f7f4ee;color:#2a2420;font:16px/1.75 'Noto Sans KR',system-ui,sans-serif}
main{max-width:640px;margin:0 auto;padding:24px max(16px,env(safe-area-inset-left))}
h1{font-size:1.4rem;margin:.2em 0}h2{font-size:1.1rem;margin:1.6em 0 .4em;color:#6b4e16}
.q{background:#fff;border-left:4px solid #c9a24a;padding:10px 14px;border-radius:6px;overflow-wrap:anywhere}
.note{font-size:.85rem;color:#7a6f63}p{margin:.5em 0;overflow-wrap:anywhere}</style></head>
<body><main><p class="note">운영자 확인용 미리보기 · ${note}</p><h1>${esc(paid.title)}</h1>
${paid.question ? `<p class="q">${esc(paid.question)}</p>` : ''}${chapters}</main></body></html>`;
}

export async function handleDraw(req, url, c, env, { lib = CARD_LIB, fetchFn = fetch } = {}) {
  const p = url.pathname, m = req.method, db = env.DB;
  let hit;

  if (m === 'POST' && p === '/api/draw') {
    const b = await body(req);
    const genre = genreById(b?.genre);
    if (!genre) return json({ error: 'bad genre' }, 400);
    const question = typeof b.question === 'string' ? [...b.question.trim()].slice(0, Q_MAX).join('') : '';
    const me = await currentUser(c, db, req).catch(() => null);
    const id = newDrawId();
    const { order } = makeDraw();
    await db.prepare('INSERT INTO draws (id, genre, deck, picks, question, user_id, created_at, data) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)')
      .bind(id, genre.id, DECK, question, me?.id || null, new Date().toISOString(), JSON.stringify({ order })).run();
    const plan = genre.planId ? planById(genre.planId) : null;
    return json({ id, need: genre.spread.length, order, plan: plan ? { id: plan.id, price: plan.price } : null }, 201);
  }

  if (m === 'POST' && (hit = p.match(new RegExp(`^/api/draw/${DRAW_ID}/picks$`)))) {
    const d = await load(db, hit[1]);
    if (!d) return json({ error: 'not found' }, 404);
    if (d.picks) return json({ error: 'already picked' }, 409);
    const b = await body(req);
    const need = genreById(d.genre).spread.length;
    if (!validPicks(b?.picks, need, d.data.order.length)) return json({ error: 'bad picks' }, 400);
    const picks = b.picks.map(i => d.data.order[i]);
    // 동시에 두 번 와도 먼저 들어간 하나만 남게 picks IS NULL 조건으로 쓴다
    const r = await db.prepare('UPDATE draws SET picks = ? WHERE id = ? AND picks IS NULL').bind(JSON.stringify(picks), d.id).run();
    if (!r.meta.changes) return json({ error: 'already picked' }, 409);
    return json({ reading: freeReading(lib, { genre: d.genre, picks, question: d.question }) });
  }

  if (m === 'GET' && (hit = p.match(new RegExp(`^/api/draw/${DRAW_ID}$`)))) {
    const d = await load(db, hit[1]);
    if (!d) return json({ error: 'not found' }, 404);
    return json({ genre: d.genre, picks: d.picks, reading: d.picks ? freeReading(lib, { genre: d.genre, picks: d.picks, question: d.question }) : null });
  }

  if (m === 'GET' && (hit = p.match(new RegExp(`^/reading/${DRAW_ID}/preview$`)))) {
    const notFound = () => new Response('not found', { status: 404 });
    if (!isOwner(c, req, await currentUser(c, db, req).catch(() => null))) return notFound();
    const d = await load(db, hit[1]);
    if (!d?.picks) return notFound();
    const { paid, ai } = await fullReading(env, db, d, { lib, fetchFn });
    return new Response(previewHtml(paid, ai), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }

  return null;
}
