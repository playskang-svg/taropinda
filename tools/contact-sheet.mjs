// 검수용: 덱 하나의 원본을 한 장으로 모은다. 사용: node tools/contact-sheet.mjs <deck> <out.png>
import sharp from 'sharp';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

const [deck, out] = process.argv.slice(2);
const dir = join('assets-src/decks/raw', deck);
const files = (await readdir(dir)).filter(f => f.endsWith('.png')).sort();
const W = 300, H = 450, GAP = 10;
const tiles = await Promise.all(files.map(f => sharp(join(dir, f)).resize(W, H, { fit: 'cover' }).png().toBuffer()));
await sharp({ create: { width: files.length * (W + GAP) + GAP, height: H + GAP * 2, channels: 3, background: '#222' } })
  .composite(tiles.map((input, i) => ({ input, left: GAP + i * (W + GAP), top: GAP })))
  .png().toFile(out);
console.log(out, files.join(' '));
