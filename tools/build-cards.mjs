// content/cards/*.json 중 검사를 통과한 카드만 src/reading/cards.gen.js 로 묶는다.
// 사용: node tools/build-cards.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { contentFiles, checkFile } from './check-cards.mjs';

const OUT = fileURLToPath(new URL('../src/reading/cards.gen.js', import.meta.url));

const cards = {};
const skipped = [];
for (const f of contentFiles()) {
  const { id, obj, problems } = checkFile(f);
  if (problems.length) skipped.push(`${id} (${problems.length}건)`);
  else cards[id] = obj;
}
const body = JSON.stringify(cards);
const version = createHash('sha1').update(body).digest('hex').slice(0, 10);
const count = Object.keys(cards).length;
mkdirSync(fileURLToPath(new URL('../src/reading/', import.meta.url)), { recursive: true });
writeFileSync(OUT, `// 생성물: node tools/build-cards.mjs (손으로 고치지 말 것, content/cards 를 고친다)\nexport default ${JSON.stringify({ version, count, cards })};\n`);
console.log(`cards.gen.js: ${count}장 (version ${version})${skipped.length ? `, 빠짐: ${skipped.join(', ')}` : ''}`);
