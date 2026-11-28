// 풀이 낭독(서버): MonoGPT MonoRouter 의 OpenAI 호환 TTS(gpt-4o-mini-tts). 사주 src/pages/report-tts.js 를 옮겼다.
// 키: MONOROUTER_KEY. 없으면 부르는 쪽이 503 을 주고 화면은 기기 음성으로 읽는다.
import crypto from 'node:crypto';
import { teacherById } from '../public/js/taro/teachers.js';
import { BRAND } from './brand.js';

export const TTS_MODEL = 'gpt-4o-mini-tts';
export const TTS_BASE = 'https://monogpt.kr/api/monorouter/v1/openai';

export function ttsVoice(teacherId) {
  const t = teacherById(teacherId)?.tts || { voice: 'marin', who: 'a warm, calm Korean woman in her 30s' };
  return {
    voice: t.voice,
    instructions: `Voice: ${t.who}. Speak natural, fluent standard Korean like a native speaker, reading a personal tarot reading to one listener. ` +
      'Unhurried pace, short natural pauses at commas and sentence ends, soft endings on -요/-니다. Warm and sincere, not theatrical, no foreign accent.',
  };
}

// 같은 목소리·같은 글은 캐시에서 다시 쓴다(다시 듣기·같은 문장)
export async function speak({ key, base = TTS_BASE, teacherId, text, fetchFn = fetch, cache = globalThis.caches?.default, ctx }) {
  const { voice, instructions } = ttsVoice(teacherId), input = String(text).trim();
  const id = crypto.createHash('sha256').update([TTS_MODEL, voice, instructions, input].join('\n')).digest('hex');
  const ck = new Request(`${BRAND.origin}/__tts/${id}.mp3`);
  const hit = cache && await cache.match(ck).catch(() => null);
  if (hit) return hit;
  let r;
  try {
    r = await fetchFn(`${base}/audio/speech`, {
      method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: TTS_MODEL, voice, input, instructions, response_format: 'mp3' }),
    });
  } catch (e) { console.error('[tts] fetch', e?.message); return null; }
  if (!r.ok || !/^audio\//.test(r.headers.get('content-type') || '')) {
    console.error('[tts] 실패', r.status, (await r.text().catch(() => '')).slice(0, 200));
    return null;
  }
  const buf = await r.arrayBuffer();
  const res = new Response(buf, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'private, max-age=86400' } });
  if (cache) {
    const put = cache.put(ck, new Response(buf, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=2592000' } })).catch(() => {});
    if (ctx?.waitUntil) ctx.waitUntil(put); else await put;
  }
  return res;
}
