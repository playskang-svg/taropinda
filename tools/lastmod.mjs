// 사이트맵 lastmod·JSON-LD dateModified 를 "내용이 실제로 바뀐 날"로 유지한다.
// 페이지별 해시를 lastmod.json 에 남겨 두고, 해시가 같으면 예전 날짜를 그대로 쓴다.
// 해시는 캐시버스터(?v=)와 날짜를 뺀 내용 기준이라 재빌드만으로는 날짜가 바뀌지 않는다.
// (사주 사이트 4곳 palja·taro·insang·fortune 에 같은 파일을 복사해 쓴다)
import fs from 'node:fs';
import crypto from 'node:crypto';

const norm = s => s.replace(/[?&]v=[\w.-]+/g, '').replace(/\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d\d:?\d\d)?)?/g, '');

export function lastmodStore(file, today) {
  const db = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const next = {};
  return {
    // content 의 해시로 날짜를 정하고, html 이면 JSON-LD 날짜도 그 날짜로 맞춘다
    stamp(path, content, { pub = false } = {}) {
      const h = crypto.createHash('sha1').update(norm(content)).digest('hex').slice(0, 12);
      const p = db[path];
      const mod = p && p[0] === h ? p[1] : today;
      const published = p?.[2] || today;
      next[path] = [h, mod, published];
      let html = content.replace(/("dateModified"\s*:\s*")[^"]*"/g, `$1${mod}"`);
      if (pub) html = html.replace(/("datePublished"\s*:\s*")[^"]*"/g, `$1${published}"`);
      return { mod, html };
    },
    save() { fs.writeFileSync(file, JSON.stringify(next, null, 0).replace(/\],"/g, '],\n"') + '\n'); },
  };
}

// 자체 점검: node tools/lastmod.mjs
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const f = `${process.env.TEMP || '/tmp'}/lastmod-selftest.json`;
  fs.rmSync(f, { force: true });
  const a = lastmodStore(f, '2026-01-01');
  const r1 = a.stamp('/x', '<p>hi</p><script src="/a.js?v=1"></script>{"dateModified":"2025-05-05","datePublished":"2025-05-05"}', { pub: true });
  console.assert(r1.mod === '2026-01-01' && r1.html.includes('"dateModified":"2026-01-01"'), 'first stamp');
  a.save();
  const b = lastmodStore(f, '2026-02-02');
  console.assert(b.stamp('/x', '<p>hi</p><script src="/a.js?v=2"></script>{"dateModified":"2026-02-02","datePublished":"2026-01-01"}').mod === '2026-01-01', 'same content keeps date');
  console.assert(b.stamp('/y', '<p>new</p>').mod === '2026-02-02', 'new page gets today');
  b.save();
  const c = lastmodStore(f, '2026-03-03');
  const r3 = c.stamp('/x', '<p>changed</p>{"datePublished":"x"}', { pub: true });
  console.assert(r3.mod === '2026-03-03' && r3.html.includes('"datePublished":"2026-01-01"'), 'changed content gets today, published kept');
  fs.rmSync(f, { force: true });
  console.log('lastmod self-test ok');
}
