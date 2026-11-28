// 지금 사이트의 인사 음성은 ElevenLabs 로 만들었다(docs/voices.md). 이 스크립트는 MonoGPT 목소리로 다시 만들 때의 대안이다.
// 선생님 인사 음성 만들기: 선생님마다 voice.samples[0] 을 서버 낭독 목소리로 읽어 public/audio/teachers/<id>-hello.mp3 로 저장.
// 실행: MONOROUTER_KEY=... node tools/make-hello.mjs  (이미 있는 파일은 건너뜀, --force 로 다시)
// 다 만든 뒤 teachers.js 의 hello 를 사람이 true 로 바꾼다(들어 보고 고르기).
import { mkdir, writeFile, access } from 'node:fs/promises';
import { TEACHERS } from '../public/js/taro/teachers.js';
import { speak } from '../src/tts.js';

const key = (process.env.MONOROUTER_KEY || '').trim();
if (!key) { console.error('MONOROUTER_KEY 가 없어요. 키를 넣고 다시 실행해 주세요.'); process.exit(1); }
const force = process.argv.includes('--force');
const dir = new URL('../public/audio/teachers/', import.meta.url);
await mkdir(dir, { recursive: true });
const made = [];
for (const t of TEACHERS) {
  const out = new URL(`${t.id}-hello.mp3`, dir);
  if (!force && await access(out).then(() => true, () => false)) { console.log('건너뜀', t.id); continue; }
  const r = await speak({ key, teacherId: t.id, text: t.voice.samples[0], cache: null });
  if (!r) { console.error('실패', t.id); continue; }
  await writeFile(out, Buffer.from(await r.arrayBuffer()));
  made.push(t.id);
  console.log('만듦', t.id);
}
console.log(`만든 파일 ${made.length}개: ${made.join(', ')}. 들어 보고 teachers.js 의 hello 를 true 로 바꿔 주세요.`);
