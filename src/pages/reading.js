// 결제한 풀이 페이지 /reading/<주문id>?k=<열쇠>. 결제 전이면 확인 중 화면, 결제됐으면 책 화면.
// 열쇠가 틀리면 주문이 있는지조차 드러내지 않고 404.
import { BRAND } from '../brand.js';
import { orderStore, keyOk } from '../orders.js';
import { loadDraw, fullReading } from '../draw.js';
import { cardById } from '../../public/js/taro/cards.js';
import { genreById, ROLES } from '../../public/js/taro/genres.js';
import { teacherOfGenre } from '../../public/js/taro/teachers.js';
import { esc, jsonScript, page, html } from './shell.js';
import { hasPhoto } from './teacher.js';

const ORDER_PATH = /^\/reading\/(T[A-Za-z0-9]{21})$/;
const NO_STORE = { 'cache-control': 'no-store' };
export const ASK_QUOTA = 1;   // 스펙 5장: 결제한 풀이마다 선생님께 질문 1개

const notFound = () => html(page({ title: `찾을 수 없어요 | ${BRAND.name}`, noindex: true,
  body: '<main class="wrap"><h1>풀이를 찾을 수 없어요</h1><p>받은 주소를 그대로 열어 주세요.</p><p><a href="/my">내 풀이로 가요</a></p></main>' }), 404, NO_STORE);

// 주문 id·열쇠가 맞고 결제된 주문과 그 뽑기. 아니면 null (듣기·질문 API 도 쓴다)
export async function paidOrder(c, db, id, k) {
  if (!c.secret || !keyOk(c.secret, id, k)) return null;
  const order = await orderStore(db).get(id);
  if (order?.state !== 'paid') return null;
  const draw = await loadDraw(db, order.data.drawId);
  return draw?.picks ? { order, draw } : null;
}

function pendingPage(id, k) {
  return page({ title: `결제 확인 중 | ${BRAND.name}`, noindex: true, body: `<main class="wrap center"><h1>결제 확인 중이에요</h1>
<p class="lead">결제가 확인되면 이 화면이 풀이로 바뀌어요. 창을 닫지 말고 잠시만 기다려 주세요.</p><p class="spinner" aria-hidden="true"></p></main>
<script>(function(){var u='/api/order/status?id=${id}&k=${encodeURIComponent(k)}',n=0;function t(){fetch(u,{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){if(j.state==='paid'||j.state==='canceled')location.reload();else if(++n<150)setTimeout(t,2000)}).catch(function(){if(++n<150)setTimeout(t,2000)})}setTimeout(t,2000)})();</script>` });
}

const canceledPage = () => page({ title: `환불된 풀이 | ${BRAND.name}`, noindex: true,
  body: '<main class="wrap"><h1>환불된 풀이예요</h1><p class="lead">이 주문은 결제가 취소되어 풀이를 열 수 없어요. 궁금한 점은 고객센터로 알려 주세요.</p><p><a class="btn" href="/">카드 다시 뽑기</a></p></main>' });

export function bookHtml({ order, draw, paid, teacher, photo }) {
  const g = genreById(draw.genre);
  const cards = draw.picks.map((p, i) => ({ ...cardById(p.id), reversed: p.reversed, role: ROLES[g.spread[i]].label }));
  const strip = `<ul class="b-cards">${cards.map(c => `<li><img class="${c.reversed ? 'rev' : ''}" src="/proto/decks/${esc(draw.deck)}/${esc(c.id)}.webp" alt="${esc(c.ko)}" width="120" height="180" loading="lazy">
<span><small>${esc(c.role)}</small>${esc(c.ko)}${c.reversed ? ' (역)' : ''}</span></li>`).join('')}</ul>`;
  const sections = paid.chapters.map((ch, i) => {
    const head = ch.id === 'cover' ? `<div class="b-teacher">${photo ? `<img src="/img/teachers/${teacher.id}.webp" alt="${esc(teacher.name)} 선생님(AI로 만든 이미지)" width="96" height="128">` : ''}
<p><b>${esc(teacher.name)}</b> AI 타로 선생님<br><small>${esc(teacher.title)}</small></p></div>
${paid.question ? `<blockquote class="b-q">${esc(paid.question)}</blockquote>` : ''}` : '';
    return `<section data-page id="p${i + 1}" data-title="${esc(ch.title)}"><h2>${esc(ch.title)}</h2>${head}
${ch.id === 'cover' || ch.id === 'cards' ? strip : ''}<div data-tts hidden></div>
${ch.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}</section>`;
  }).join('\n');
  const toc = `<nav data-toc aria-label="목차"><ol>${paid.chapters.map((ch, i) => `<li><a href="#p${i + 1}">${esc(ch.title)}</a></li>`).join('')}</ol></nav>`;
  const asks = order.data.asks || [];
  const data = { orderId: order.id, key: '', teacherId: teacher.id, ask: { left: Math.max(0, ASK_QUOTA - asks.length), items: asks } };
  return { toc, sections, data };
}

export async function handleReading(req, url, c, env, { lib, fetchFn } = {}) {
  const m = req.method === 'GET' && url.pathname.match(ORDER_PATH);
  if (!m) return null;
  const k = url.searchParams.get('k') || '';
  if (!c.secret || !keyOk(c.secret, m[1], k)) return notFound();
  const db = env.DB, order = await orderStore(db).get(m[1]);
  if (!order) return notFound();
  if (order.state === 'canceled') return html(canceledPage(), 200, NO_STORE);
  if (order.state !== 'paid') return html(pendingPage(order.id, k), 200, NO_STORE);
  const draw = await loadDraw(db, order.data.drawId);
  if (!draw?.picks) return notFound();
  const { paid } = await fullReading(env, db, draw, { lib, fetchFn });
  const teacher = teacherOfGenre(draw.genre);
  const { toc, sections, data } = bookHtml({ order, draw, paid, teacher, photo: await hasPhoto(env, url.origin, teacher.id) });
  data.key = k;
  const body = `<main class="wrap book-wrap"><p class="eyebrow">${esc(teacher.name)} 선생님 상세 풀이</p><h1>${esc(paid.title)}</h1>
${toc}<article data-book>${sections}</article>
<p class="fine">AI 타로 선생님이 쓴 풀이예요. 결정을 돕는 참고 자료이고, 의료·법률·투자 판단을 대신하지 않아요.</p></main>
<script type="application/json" id="reading-data">${jsonScript(data)}</script>
<script type="module" src="/js/taro/book.js"></script>`;
  return html(page({ title: `${paid.title} | ${BRAND.name}`, noindex: true, css: ['/css/book.css'], body }), 200, NO_STORE);
}
