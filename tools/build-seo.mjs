// 검색용 정적 페이지: 카드 사전(/cards/, /cards/<id>/ 78장) + sitemap.xml + robots.txt 를 public/ 에 만든다.
// 사용: node tools/build-seo.mjs  (content/cards 를 고친 뒤 다시 돌린다)
// 공개 범위: 인생핀다와 같은 규칙. 카드 사전용 general 은 전체, 주제별(연애·재물 등)은 한 줄(line)만. 주제별 상세 문장은 유료 풀이 몫이라 싣지 않는다.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { CARDS, SUITS } from '../public/js/taro/cards.js';
import { TEACHERS } from '../public/js/taro/teachers.js';
import { FAMILY } from '../public/js/taro/family.js';
import { page, esc, jsonScript } from '../src/pages/shell.js';
import { BRAND } from '../src/brand.js';
import { SPREADS } from './spreads-data.mjs';
import { lastmodStore } from './lastmod.mjs';

const root = new URL('../', import.meta.url);
const P = rel => fileURLToPath(new URL(rel, root));
const card = id => JSON.parse(readFileSync(P(`content/cards/${id}.json`), 'utf8'));
const today = new Date().toISOString().slice(0, 10);
const TOPICS = [['love', '연애'], ['reunion', '재회·속마음'], ['gunghap', '궁합'], ['money', '재물'], ['career', '직업·이직'], ['exam', '시험·합격'], ['life', '인생 고민']];
const LEAN = { yes: '예 쪽', no: '아니오 쪽', wait: '조금 더 지켜보기' };
const GENRE_OF = { love: 'love', reunion: 'reunion', gunghap: 'gunghap', money: 'money', career: 'career', exam: 'exam', life: 'life' };
const family = id => FAMILY.find(f => f.id === id);

// 썸네일(목록용 200x300). 원본은 /proto/decks/night-gold/<id>.webp (600x900)
mkdirSync(P('public/cards/thumb'), { recursive: true });
for (const c of CARDS) {
  const out = P(`public/cards/thumb/${c.id}.webp`);
  if (!existsSync(out)) await sharp(P(`public/proto/decks/night-gold/${c.id}.webp`)).resize(200, 300).webp({ quality: 72 }).toFile(out);
}

const groups = [['major', '메이저 아르카나 22장'], ...Object.entries(SUITS).map(([k, v]) => [k, `${v} 14장`])];
const inGroup = g => CARDS.filter(c => (g === 'major' ? c.arcana === 'major' : c.suit === g));
const cardName = c => `${c.ko} 카드`;

function side(c, s, label) {
  const g = s.general;
  const lines = TOPICS.filter(([k]) => s[k]?.line).map(([k, t]) => `<p><b>${t}</b> · ${esc(s[k].line)} <a href="/?genre=${GENRE_OF[k]}">${t} 타로 보기</a></p>`).join('');
  return `<section class="c-box"><h2>${esc(cardName(c))} ${label} 뜻</h2>
<ul class="c-kw">${s.keywords.map(k => `<li>${esc(k)}</li>`).join('')}</ul>
<p><b>${esc(g.line)}</b></p>${g.detail.map(d => `<p>${esc(d)}</p>`).join('')}
<p>조언: ${esc(g.advice)}</p>
${s.yesno ? `<p>예/아니오로 물으면 <b>${LEAN[s.yesno.lean] || ''}</b>이에요. ${esc(s.yesno.line)}</p>` : ''}
<h3>주제별 한 줄</h3>${lines}</section>`;
}

const clampDesc = s => s.length > 148 ? s.slice(0, 145) + '...' : s;
const clampTitle = s => s.length > 60 ? s.slice(0, 57) + '...' : s;

function cardPage(c, i) {
  const d = card(c.id);
  const prev = CARDS[(i + CARDS.length - 1) % CARDS.length];
  const next = CARDS[(i + 1) % CARDS.length];
  const groupKey = c.arcana === 'major' ? 'major' : c.suit;
  const peers = inGroup(groupKey).filter(x => x.id !== c.id);
  const pos = inGroup(groupKey).findIndex(x => x.id === c.id);
  const related = [1, 2, 3, 4].map(k => peers[(pos + k) % peers.length]).filter((x, idx, arr) => x && arr.findIndex(y => y.id === x.id) === idx);
  const path = `/cards/${c.id}/`;
  const title = clampTitle(`${cardName(c)} 뜻 · 정방향 역방향 풀이 | ${BRAND.name}`);
  const desc = clampDesc(`${c.ko}(${c.en}) 타로 카드 뜻과 해석. 정방향은 ${d.upright.keywords.join('·')}, 역방향은 ${d.reversed.keywords.join('·')}이며 연애·재회·재물·이직 주제별 한 줄 풀이를 정리했어요.`);
  const p2027 = family('palja');
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Article', headline: `${cardName(c)} 뜻: 정방향과 역방향`, description: desc, inLanguage: 'ko', image: `${BRAND.origin}/proto/decks/night-gold/${c.id}.webp`, mainEntityOfPage: BRAND.origin + path, author: { '@type': 'Organization', name: BRAND.name }, publisher: { '@type': 'Organization', name: BRAND.name }, dateModified: today },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: BRAND.name, item: BRAND.origin + '/' },
      { '@type': 'ListItem', position: 2, name: '타로 카드 사전', item: BRAND.origin + '/cards/' },
      { '@type': 'ListItem', position: 3, name: cardName(c), item: BRAND.origin + path }] }] };
  const body = `<main class="wrap">
<p class="eyebrow"><a href="/cards/">타로 카드 사전</a> · ${c.arcana === 'major' ? '메이저 아르카나' : `${SUITS[c.suit]} 마이너 아르카나`}</p>
<h1>${esc(cardName(c))} 뜻 <small style="font-weight:400;color:var(--fg-3)">${esc(c.en)}</small></h1>
<div class="c-hero"><img src="/proto/decks/night-gold/${c.id}.webp" width="600" height="900" alt="${esc(c.ko)} 타로 카드 그림"><div>
<p class="lead">${esc(d.upright.general.line)}</p>
<p>정방향 열쇠말: ${esc(d.upright.keywords.join(', '))}<br>역방향 열쇠말: ${esc(d.reversed.keywords.join(', '))}</p>
<p><a class="btn" href="/">고민 떠올리며 카드 뽑기</a></p></div></div>
${side(c, d.upright, '정방향')}
${side(c, d.reversed, '역방향')}
<section class="c-box"><h2>함께 보면 좋은 타로 카드</h2><ul>${related.map(r => `<li><a href="/cards/${r.id}/">${esc(cardName(r))} (${esc(r.en)}) 뜻 보기</a></li>`).join('')}</ul></section>
<div class="c-cross"><p>카드 한 장보다 1년 흐름이 궁금하다면, 생년월일로 보는 사주가 더 맞을 수 있어요.</p>
<p><a href="https://palja.pinda.kr/2027/" data-family="palja" data-placement="card">${esc(p2027.name)} 2027 신년운세 무료로 보기 →</a></p></div>
<nav class="c-nav" aria-label="이전·다음 카드"><a href="/cards/${prev.id}/">← ${esc(prev.ko)}</a><a href="/cards/">전체 78장</a><a href="/cards/${next.id}/">${esc(next.ko)} →</a></nav>
<p class="fine">타로 풀이는 마음을 정리하는 참고 콘텐츠이며 의료·법률·투자 조언이 아니에요.</p>
</main>`;
  return page({ title, desc, path, body, head: `<meta property="og:title" content="${esc(cardName(c))} 뜻 · 정방향 역방향"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${BRAND.origin}/og.jpg"><meta property="og:url" content="${BRAND.origin}${path}"><meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">${jsonScript(ld)}</script>` });
}

function indexPage() {
  const path = '/cards/';
  const list = groups.map(([g, label]) => `<h2>${label}</h2><ul class="c-grid">${inGroup(g).map(c => `<li><a href="/cards/${c.id}/"><img src="/cards/thumb/${c.id}.webp" width="200" height="300" loading="lazy" alt="${esc(c.ko)} 카드">${esc(c.ko)}</a></li>`).join('')}</ul>`).join('');
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'ItemList', name: '타로 카드 78장 뜻', itemListElement: CARDS.map((c, i) => ({ '@type': 'ListItem', position: i + 1, url: `${BRAND.origin}/cards/${c.id}/`, name: cardName(c) })) },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: BRAND.name, item: BRAND.origin + '/' },
      { '@type': 'ListItem', position: 2, name: '타로 카드 사전', item: BRAND.origin + path }] }] };
  const body = `<main class="wrap">
<p class="eyebrow">타로 카드 사전</p>
<h1>타로 카드 78장 뜻, 정방향과 역방향</h1>
<p class="lead">메이저 22장과 마이너 56장(완드·컵·소드·펜타클)의 뜻을 열쇠말, 정방향·역방향 풀이, 연애·재물·이직 한 줄로 정리했어요. 내 고민에 맞는 카드는 <a href="/">직접 뽑아 보세요</a>. 어떻게 펼칠지 고민이라면 <a href="/spreads/">타로 배열법 모음</a>(2027 신년·연애·재회·이직)을 먼저 보세요.</p>
${list}
</main>`;
  return page({ title: `타로 카드 뜻 78장 총정리 · 정방향 역방향 | ${BRAND.name}`, desc: '타로 카드 78장 뜻을 한곳에 모았어요. 메이저 22장과 마이너 56장 카드별 정방향·역방향 열쇠말과 연애·재회·재물·이직 주제별 한 줄 풀이를 무료로 확인해 보세요.', path, body, head: `<meta property="og:title" content="타로 카드 78장 뜻 총정리"><meta property="og:image" content="${BRAND.origin}/og.jpg"><meta property="og:url" content="${BRAND.origin}${path}"><script type="application/ld+json">${jsonScript(ld)}</script>` });
}

// 스프레드(배열법) 안내: /spreads/ + /spreads/<slug>/
const byId = Object.fromEntries(CARDS.map(c => [c.id, c]));
function spreadPage(s) {
  const path = `/spreads/${s.slug}/`;
  const others = SPREADS.filter(o => o.slug !== s.slug);
  const p2027 = family('palja');
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Article', headline: s.title, description: s.desc, inLanguage: 'ko', mainEntityOfPage: BRAND.origin + path, author: { '@type': 'Organization', name: BRAND.name }, publisher: { '@type': 'Organization', name: BRAND.name }, dateModified: today },
    { '@type': 'FAQPage', mainEntity: s.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: BRAND.name, item: BRAND.origin + '/' },
      { '@type': 'ListItem', position: 2, name: '타로 배열법', item: BRAND.origin + '/spreads/' },
      { '@type': 'ListItem', position: 3, name: s.h1, item: BRAND.origin + path }] }] };
  const body = `<main class="wrap">
<p class="eyebrow"><a href="/spreads/">타로 배열법</a> · <a href="/cards/">카드 사전</a></p>
<h1>${esc(s.h1)}</h1>
<section class="c-box"><h2>한눈에 보기</h2><p class="lead">${esc(s.answer)}</p>
<p><a class="btn" href="/?genre=${s.genre}">이 고민으로 지금 카드 뽑기</a></p></section>
<section class="c-box"><h2>자리별 뜻</h2><table class="c-table"><thead><tr><th>자리</th><th>읽는 법</th></tr></thead><tbody>${s.positions.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></section>
${s.timing ? `<section class="c-box"><h2>${esc(s.timing.h2)}</h2><p>${esc(s.timing.lead)}</p><table class="c-table"><thead><tr><th>시점</th><th>이런 분께 맞아요</th></tr></thead><tbody>${s.timing.rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table><p>${esc(s.timing.note)}</p></section>` : ''}
<section class="c-box"><h2>펼치는 순서</h2><ol>${s.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol><p>${esc(s.tip)}</p></section>
<section class="c-box"><h2>이 배열에서 자주 이야기되는 카드</h2><ul>${s.cards.filter(([id]) => byId[id]).map(([id, t]) => `<li><a href="/cards/${id}/">${esc(cardName(byId[id]))}</a>: ${esc(t)}</li>`).join('')}</ul><p>나머지 카드 뜻은 <a href="/cards/">타로 카드 78장 사전</a>에서 찾아보세요.</p></section>
<section class="c-box"><h2>자주 묻는 질문</h2>${s.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</section>
<div class="c-cross"><p>한 해의 큰 흐름은 생년월일로 보는 사주가 더 맞을 수 있어요.</p>
<p><a href="https://palja.pinda.kr/2027/" data-family="palja" data-placement="spread">${esc(p2027.name)} 2027 신년운세 무료로 보기 →</a></p></div>
<nav class="c-nav" aria-label="다른 배열법">${others.map(o => `<a href="/spreads/${o.slug}/">${esc(o.h1.split(':')[0])}</a>`).join('')}</nav>
<p class="fine">타로 풀이는 마음을 정리하는 참고 콘텐츠이며 결과를 보장하지 않아요. 의료·법률·투자 조언이 아니에요.</p>
</main>`;
  return page({ title: clampTitle(`${s.title} | ${BRAND.name}`), desc: clampDesc(s.desc), path, body, head: `<meta property="og:title" content="${esc(s.title)}"><meta property="og:description" content="${esc(s.desc)}"><meta property="og:image" content="${BRAND.origin}/og.jpg"><meta property="og:url" content="${BRAND.origin}${path}"><meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">${jsonScript(ld)}</script>` });
}
function spreadIndex() {
  const path = '/spreads/';
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'CollectionPage', name: '타로 배열법 모음', url: BRAND.origin + path, inLanguage: 'ko' },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: BRAND.name, item: BRAND.origin + '/' },
      { '@type': 'ListItem', position: 2, name: '타로 배열법', item: BRAND.origin + path }] }] };
  const body = `<main class="wrap">
<p class="eyebrow">타로 배열법</p>
<h1>타로 배열법 모음: 2027 신년, 연애, 재회, 이직</h1>
<p class="lead">고민에 맞는 배열을 고르면 카드 풀이가 훨씬 또렷해져요. 자리별 뜻과 펼치는 순서, 자주 나오는 카드를 함께 정리했어요.</p>
<ul>${SPREADS.map(s => `<li><a href="/spreads/${s.slug}/"><b>${esc(s.title)}</b></a><br>${esc(s.desc)}</li>`).join('')}</ul>
<p>카드 한 장 한 장의 뜻은 <a href="/cards/">타로 카드 78장 사전</a>에 있어요.</p>
</main>`;
  return page({ title: `타로 배열법 모음 · 2027 신년·연애·재회·이직 | ${BRAND.name}`, desc: '2027 신년 타로 3장·12장, 연애 3장, 재회 4장, 이직 선택 5장 배열법을 한곳에 모았어요. 자리별 뜻과 펼치는 순서, 자주 나오는 카드까지 확인해 보세요.', path, body, head: `<meta property="og:title" content="타로 배열법 모음"><meta property="og:image" content="${BRAND.origin}/og.jpg"><meta property="og:url" content="${BRAND.origin}${path}"><script type="application/ld+json">${jsonScript(ld)}</script>` });
}

// 홈(public/index.html) SSR 본문: JS 없이 curl 로 받아도 H1·소개·배열법·선생님·78장 목록·패밀리 5곳 링크가 그대로 보인다.
function buildHomeSeo() {
  const cardGroups = groups.map(([g, label]) =>
    `<h3>${esc(label)}</h3><ul>${inGroup(g).map(c => `<li><a href="/cards/${c.id}/">${esc(c.ko)} (${esc(c.en)})</a></li>`).join('')}</ul>`
  ).join('');
  const spreadLinks = SPREADS.map(s => `<li><a href="/spreads/${s.slug}/">${esc(s.title)}</a></li>`).join('');
  const teacherLinks = TEACHERS.map(t => `<li><a href="/t/${t.id}">${esc(t.name)} 선생님 · ${esc(t.title)}</a></li>`).join('');
  const famLinks = FAMILY.map(f => f.id === 'taro'
    ? `<li><a href="${f.url}" aria-current="page">${esc(f.name)}</a> · ${esc(f.desc)}</li>`
    : `<li><a href="${f.url}" data-family="${f.id}" data-placement="footer">${esc(f.name)}</a> · ${esc(f.desc)}</li>`
  ).join('');
  return `<article class="home-seo" style="max-width:860px;margin:64px auto 32px;padding:16px 20px;line-height:1.7">
<h1>타로핀다 — 고민을 떠올리며 고르는 무료 타로</h1>
<p>연애, 재회, 궁합, 재물, 이직, 시험, 오늘의 운세와 예/아니오 고민을 적고 78장 전용 덱에서 직접 카드를 골라 보세요. 주제별 전문 AI 타로 선생님이 무료 한 줄 풀이부터 심화 풀이까지 차분하게 읽어 드려요.</p>
<section><h2>고민별 타로 배열법 가이드</h2><ul>${spreadLinks}</ul><p><a href="/spreads/">타로 배열법 전체 보기</a></p></section>
<section><h2>장르별 AI 타로 선생님</h2><ul>${teacherLinks}</ul><p><a href="/t">선생님 8명 전체 보기</a></p></section>
<section><h2>타로 카드 78장 뜻 목록</h2><p>메이저 아르카나 22장과 마이너 아르카나 56장(완드·컵·소드·펜타클)의 정방향·역방향 풀이를 <a href="/cards/">카드 사전</a>에서 모두 볼 수 있어요.</p>${cardGroups}</section>
<footer><h2>핀다 사주·운세 패밀리</h2><ul>${famLinks}</ul></footer>
</article>`;
}
const homeHtmlPath = P('public/index.html');
const homeHtml = readFileSync(homeHtmlPath, 'utf8');
if (homeHtml.includes('<!--SEO:HOME-->')) {
  writeFileSync(homeHtmlPath, homeHtml.replace(/<!--SEO:HOME-->[\s\S]*?<!--\/SEO:HOME-->/, `<!--SEO:HOME-->${buildHomeSeo()}<!--/SEO:HOME-->`));
}
mkdirSync(P('public/spreads'), { recursive: true });
writeFileSync(P('public/spreads/index.html'), spreadIndex());
for (const s of SPREADS) { mkdirSync(P(`public/spreads/${s.slug}`), { recursive: true }); writeFileSync(P(`public/spreads/${s.slug}/index.html`), spreadPage(s)); }

rmSync(P('public/cards/index.html'), { force: true });
writeFileSync(P('public/cards/index.html'), indexPage());
CARDS.forEach((c, i) => {
  mkdirSync(P(`public/cards/${c.id}`), { recursive: true });
  writeFileSync(P(`public/cards/${c.id}/index.html`), cardPage(c, i));
});

const urls = [['/', '1.0', 'weekly'], ['/cards/', '0.8', 'monthly'], ['/t', '0.6', 'monthly'], ['/spreads/', '0.7', 'monthly'], ...SPREADS.map(s => [`/spreads/${s.slug}/`, '0.7', 'monthly']), ...TEACHERS.map(t => [`/t/${t.id}`, '0.5', 'monthly']), ...CARDS.map(c => [`/cards/${c.id}/`, '0.7', 'monthly'])];
// lastmod·dateModified 는 내용이 실제로 바뀐 날. 정적 파일은 그 HTML, 선생님 페이지(/t)는 렌더 코드와 데이터로 판단
const LM = lastmodStore(P('lastmod.json'), today);
const teacherSrc = readFileSync(P('src/pages/teacher.js'), 'utf8');
const MOD = {};
for (const [u] of urls) {
  const file = u.endsWith('/') ? P(`public${u}index.html`) : null;
  if (file && existsSync(file)) {
    const r = LM.stamp(u, readFileSync(file, 'utf8'));
    writeFileSync(file, r.html); MOD[u] = r.mod;
  } else {
    MOD[u] = LM.stamp(u, teacherSrc + JSON.stringify(TEACHERS.find(t => `/t/${t.id}` === u) || TEACHERS)).mod;
  }
}
LM.save();
writeFileSync(P('public/sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, pr, cf]) => `<url><loc>${BRAND.origin}${u}</loc><lastmod>${MOD[u]}</lastmod><changefreq>${cf}</changefreq><priority>${pr}</priority></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(P('public/robots.txt'), `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /my\nDisallow: /reading/\nDisallow: /proto/decks/k-modern/\nDisallow: /proto/decks/pastel/\n\nUser-agent: Yeti\nAllow: /\n\nSitemap: ${BRAND.origin}/sitemap.xml\n`);
console.log(`cards: ${CARDS.length}장 페이지, sitemap: ${urls.length}개 주소`);
