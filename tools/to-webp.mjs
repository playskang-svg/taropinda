// 덱 원본(PNG, 3:4) → 가운데를 2:3으로 잘라 600px 폭 WebP로 저장.
// 사용: node tools/to-webp.mjs   (assets-src/decks/raw/<deck>/<id>.png → public/proto/decks/<deck>/<id>.webp)
import sharp from 'sharp';
import { readdir, mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const RAW = 'assets-src/decks/raw', OUT = 'public/proto/decks', W = 600, H = 900, MAX_KB = 120;

for (const deck of (await readdir(RAW)).filter(d => d !== 'rejects')) { // rejects/ = 불합격 원본 보관
  await mkdir(join(OUT, deck), { recursive: true });
  for (const f of (await readdir(join(RAW, deck))).filter(f => f.endsWith('.png'))) {
    const out = join(OUT, deck, f.replace(/\.png$/, '.webp'));
    let q = 82;
    for (;;) {
      await sharp(join(RAW, deck, f)).resize(W, H, { fit: 'cover', position: 'centre' }).webp({ quality: q }).toFile(out);
      const kb = (await stat(out)).size / 1024;
      if (kb <= MAX_KB || q <= 50) { console.log(`${out} ${kb.toFixed(0)}KB q${q}`); break; }
      q -= 8;
    }
  }
}
