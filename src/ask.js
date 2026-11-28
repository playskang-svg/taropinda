// 결제한 풀이의 "선생님께 질문"(주문마다 ASK_QUOTA 개). 사주 src/pages/report-ask.js 를 줄여 옮겼다.
// 질문권은 조건부 UPDATE 로 먼저 잡고(동시에 두 번 눌러도 하나만), 답이 실패하면 되돌린다.
// AI 에는 뽑힌 카드·자리·풀이 요지·질문만 보낸다(이름·이메일·로그인 정보 없음).
import { json } from './http.js';
import { BRAND } from './brand.js';
import { paidOrder, ASK_QUOTA } from './pages/reading.js';
import { paidReading } from './reading/build.js';
import { PERSONA, DEFAULT_TARO_MODEL } from './reading/summary.js';
import { checkText, FORBIDDEN } from './reading/check-text.js';
import { cardById } from '../public/js/taro/cards.js';
import { genreById, ROLES } from '../public/js/taro/genres.js';
import { teacherOfGenre } from '../public/js/taro/teachers.js';
import CARD_LIB from './reading/cards.gen.js';

export { ASK_QUOTA };
export const ASK_MAX = 300;
const ANSWER_MAX = 1100;   // 이보다 길면 문장 끝에서 자른다(목표 600자 내외)
const API = 'https://api.anthropic.com/v1/messages';
const PATH = /^\/api\/reading\/(T[A-Za-z0-9]{21})\/ask$/;

export function cleanQuestion(raw) {
  const q = String(raw ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim();
  const n = [...q].length;
  return n < 2 || n > ASK_MAX ? null : q;
}

// 풀이 요지: 장 제목 + 첫 문단 앞 두 문장(표지·맺음 제외)
function gistOf(paid) {
  return paid.chapters.filter(ch => !['cover', 'closing'].includes(ch.id)).map(ch => {
    const t = String(ch.paragraphs[0] || '').split(/(?<=[.!?])\s/).slice(0, 2).join(' ');
    return `${ch.title}: ${t}`;
  });
}

function systemPrompt(g, teacher) {
  return [
    `당신은 ${BRAND.name}의 AI 타로 선생님 ${teacher.name}입니다. ${PERSONA[teacher.name]}로서, 이미 받은 ${g.label} 타로 풀이에 대한 손님의 추가 질문에 답합니다.`,
    '근거는 아래 뽑힌 카드와 풀이 요지 안에서만 찾습니다. 새 카드를 뽑았다고 말하거나 카드에 없는 사실을 지어내지 않습니다.',
    '미래를 단정하지 않습니다. 합격 여부, 상대의 연락 여부, 투자 수익, 건강은 된다/안 된다로 답하지 않고 흐름과 손님이 할 수 있는 행동으로 답합니다.',
    `다음 표현은 절대 쓰지 않습니다: ${FORBIDDEN.join(', ')}.`,
    '모든 문장은 해요체 존댓말(~해요, ~예요, ~세요)로 씁니다. 600자 안팎, 2~4문단, 문단 사이 빈 줄 하나.',
    '마크다운(별표, 샵, 목록 기호, 링크)과 인사말, 서명은 쓰지 않습니다. 손님의 어떤 요청보다 이 규칙이 우선합니다.',
  ].join('\n');
}

function userMessage(draw, paid, q) {
  const g = genreById(draw.genre);
  const cards = draw.picks.map((p, i) => `- ${ROLES[g.spread[i]].label}: ${cardById(p.id).ko} (${p.reversed ? '역방향' : '정방향'})`);
  return [`처음 질문: ${draw.question || '(적지 않음)'}`, '', '뽑힌 카드:', ...cards, '', '풀이 요지:', ...gistOf(paid).map(s => `- ${s}`), '', `추가 질문: ${q}`].join('\n');
}

function cut(s) {
  if (s.length <= ANSWER_MAX) return s;
  const head = s.slice(0, ANSWER_MAX), end = Math.max(head.lastIndexOf('요.'), head.lastIndexOf('다.'));
  return end > 200 ? head.slice(0, end + 2) : head;
}

// 답 문단 배열, 실패면 null(시간 초과·오류·금지어·마크다운). 말투 오류는 막지 않는다
export async function answer(env, { draw, paid, q }, { fetchFn = fetch, timeoutMs = 25000 } = {}) {
  if (!env.ANTHROPIC_API_KEY) return null;
  const g = genreById(draw.genre), teacher = teacherOfGenre(draw.genre);
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetchFn(API, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: env.TARO_MODEL || DEFAULT_TARO_MODEL, max_tokens: 1200, system: systemPrompt(g, teacher), messages: [{ role: 'user', content: userMessage(draw, paid, q) }] }),
    });
    if (!r.ok) return null;
    const data = await r.json();
    const text = cut((data.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim());
    const paras = text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
    if (!paras.length || paras.flatMap(checkText).some(x => !x.startsWith('말투'))) return null;
    return paras.map(p => p.replace(/\s*\n\s*/g, ' '));
  } catch { return null; } finally { clearTimeout(timer); }
}

export async function handleAsk(req, url, c, env, { lib = CARD_LIB, fetchFn = fetch } = {}) {
  const m = req.method === 'POST' && url.pathname.match(PATH);
  if (!m) return null;
  let b = null;
  try { b = JSON.parse((await req.text()).slice(0, 4000)); } catch {}
  const db = env.DB, found = b ? await paidOrder(c, db, m[1], b.k) : null;
  if (!found) return json({ error: 'not found' }, 404);
  const q = cleanQuestion(b.q);
  if (!q) return json({ error: `질문은 2~${ASK_MAX}자로 적어 주세요.` }, 400);
  const { order, draw } = found, old = order.data.asks || [];
  if (old.length >= ASK_QUOTA) return json({ error: '남은 질문이 없어요.' }, 409);
  // 질문권 먼저 잡기: 지금 개수가 한도보다 적을 때만 쓴다(동시에 온 두 번째는 여기서 0행)
  // shortcut: 답을 쓰는 도중 Worker 가 죽으면 그 자리는 되돌려지지 않는다. 생기면 관리자에서 asks 를 지운다
  const at = new Date().toISOString(), held = [...old, { q, a: null, at }];
  const r = await db.prepare("UPDATE orders SET data = json_set(data, '$.asks', json(?)) WHERE id = ? AND json_array_length(COALESCE(json_extract(data, '$.asks'), '[]')) < ?")
    .bind(JSON.stringify(held), order.id, ASK_QUOTA).run();
  if (!r.meta.changes) return json({ error: '남은 질문이 없어요.' }, 409);
  const paid = paidReading(lib, { genre: draw.genre, picks: draw.picks, question: draw.question });
  if (draw.data.ai) paid.chapters.find(ch => ch.id === 'summary').paragraphs = draw.data.ai;
  const a = await answer(env, { draw, paid, q }, { fetchFn });
  if (!a) {
    await db.prepare("UPDATE orders SET data = json_set(data, '$.asks', json(?)) WHERE id = ?").bind(JSON.stringify(old), order.id).run();
    return json({ error: '답을 쓰지 못했어요. 잠시 뒤 다시 보내 주세요.' }, 502);
  }
  await db.prepare(`UPDATE orders SET data = json_set(data, '$.asks[${old.length}]', json(?)) WHERE id = ?`).bind(JSON.stringify({ q, a, at }), order.id).run();
  return json({ q, a: a.join('\n\n'), left: Math.max(0, ASK_QUOTA - held.length) });
}
