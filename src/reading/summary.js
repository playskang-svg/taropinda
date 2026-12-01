// 유료 풀이의 선생님 총평: Claude 가 질문에 맞춰 쓰고, 실패하면 규칙 총평으로 대신한다. 예외를 던지지 않는다.
// AI 에는 질문 원문과 뽑힌 카드만 보낸다(이름·로그인 정보 없음).
import { cardById } from '../../public/js/taro/cards.js';
import { genreById, ROLES } from '../../public/js/taro/genres.js';
import { checkText, FORBIDDEN } from './check-text.js';
import { ruleSummary } from './build.js';

export const DEFAULT_TARO_MODEL = 'claude-sonnet-5-5'; // 사주 DEFAULT_REPORT_MODEL 과 같음
const API = 'https://api.anthropic.com/v1/messages';

export const PERSONA = {
  별이: '밝고 짧게 말하는 20대 타로 선생님',
  루나: '다정하지만 직설적으로 말하는 20대 후반 여성 타로 선생님',
  하린: '차분하게 마음을 읽어 주는 30대 여성 타로 선생님',
  소울: '두 사람 사이를 균형 있게 보는 30대 남성 타로 선생님',
  도윤: '숫자와 현실로 말하는 40대 남성 타로 선생님',
  서진: '커리어 코치처럼 정리해 주는 30대 남성 타로 선생님',
  지아: '차분히 북돋아 주는 20대 여성 타로 선생님',
  선월: '깊이 있게 삶을 읽는 50대 여성 타로 마스터',
};

function systemPrompt(genre) {
  return [
    `당신은 타로핀다의 ${genre.teacher}입니다. ${PERSONA[genre.teacher]}로서 ${genre.label} 질문에 대한 총평을 씁니다.`,
    '모든 문장은 해요체 존댓말로 끝냅니다(~해요, ~예요, ~세요). 고전풍 말투나 반말은 쓰지 않습니다.',
    `다음 표현은 절대 쓰지 않습니다: ${FORBIDDEN.join(', ')}.`,
    '미래를 단정하지 않습니다. 좋으면 좋다, 나쁘면 나쁘다고 솔직하게 말하고, 언제 무엇을 어떻게 하면 좋을지 구체적으로 알려 줍니다.',
    '뽑힌 카드와 자리의 뜻을 질문에 맞게 엮어 3~5문단으로 씁니다. 문단마다 2~3문장이고 문단 사이는 빈 줄 하나입니다.',
    '마크다운(별표, 샵, 목록 기호, 링크)과 제목, 인사말, 서명은 쓰지 않습니다. 본문만 씁니다.',
  ].join('\n');
}

function userMessage(lib, genre, picks, question) {
  const q = [...String(question || '').trim()].slice(0, 500).join('');
  const lines = picks.map((p, i) => {
    const card = cardById(p.id);
    const side = p.reversed ? 'reversed' : 'upright';
    const kw = lib.cards?.[p.id]?.[side]?.keywords || [];
    return `- ${ROLES[genre.spread[i]].label}: ${card.ko} (${p.reversed ? '역방향' : '정방향'})${kw.length ? ` — ${kw.join(', ')}` : ''}`;
  });
  return `${q ? `질문: ${q}` : '질문: (따로 적지 않음, 지금의 흐름 전반)'}\n\n뽑힌 카드:\n${lines.join('\n')}`;
}

export async function aiSummary(env, lib, { genre, picks, question }, { fetchFn = fetch, timeoutMs = 25000 } = {}) {
  const rule = error => ({ source: 'rule', paragraphs: ruleSummary(lib, { genre, picks }), error });
  const g = genreById(genre);
  if (!env?.ANTHROPIC_API_KEY) return rule('no_key');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchFn(API, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: env.TARO_MODEL || DEFAULT_TARO_MODEL,
        max_tokens: 1500,
        system: systemPrompt(g),
        messages: [{ role: 'user', content: userMessage(lib, g, picks, question) }],
      }),
    });
    if (!res.ok) return rule(`http_${res.status}`);
    const data = await res.json();
    const text = (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim();
    if (!text) return rule('empty');
    // 줄바꿈을 합치기 전에 검사해야 문단 안의 제목·목록 기호가 잡힌다
    const raw = text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
    if (raw.length < 3 || raw.length > 5) return rule(`문단 ${raw.length}개`);
    const problems = raw.flatMap(checkText);
    const paragraphs = raw.map(p => p.replace(/\s*\n\s*/g, ' '));
    if (problems.length) return rule(problems[0]);
    return { source: 'ai', paragraphs };
  } catch (e) {
    return rule(e?.name === 'AbortError' || ctrl.signal.aborted ? 'timeout' : `fetch: ${e?.message || e}`);
  } finally {
    clearTimeout(timer);
  }
}
