// 선생님 목록(/t)과 상세(/t/<id>). 사주핀다 포스터 페이지를 줄여 옮겼다.
import { BRAND, planById } from '../brand.js';
import { TEACHERS, teacherById } from '../../public/js/taro/teachers.js';
import { genreById } from '../../public/js/taro/genres.js';
import { esc, won, jsonScript, page, html } from './shell.js';

const photoSrc = id => `/img/teachers/${id}.webp`;
const askHref = (g, q) => `/?genre=${encodeURIComponent(g)}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
const priceOf = g => { const p = g.planId && planById(g.planId); return p ? won(p.price) : '무료'; };

export function renderTeacherList({ photos = {} } = {}) {
  const items = TEACHERS.map(t => `<li><a class="t-item" href="/t/${t.id}">
  ${photos[t.id] ? `<img src="${photoSrc(t.id)}" alt="${esc(t.name)} 선생님" width="120" height="160" loading="lazy">` : ''}
  <span><b>${esc(t.name)}</b><small>${esc(t.title)}</small><em>${esc(t.genres.map(g => genreById(g).label).join(' · '))}</em></span></a></li>`).join('');
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: BRAND.name, item: BRAND.origin + '/' },
          { '@type': 'ListItem', position: 2, name: '타로 선생님', item: BRAND.origin + '/t' },
        ],
      },
    ],
  };
  return page({
    title: `타로 선생님 소개 · 장르별 전문 AI 타로 | ${BRAND.name}`, path: '/t',
    desc: '연애·재회·궁합·재물·직업·시험·인생 고민까지, 장르마다 전문 AI 타로 선생님 8명이 78장 전용 덱으로 카드를 읽어 드려요. 고민에 맞는 선생님을 골라 무료로 시작해 보세요.',
    head: `<script type="application/ld+json">${jsonScript(ld)}</script>`,
    body: `<main class="wrap"><h1 class="t-h1">타로 선생님</h1><p class="lead">장르마다 전문 AI 타로 선생님이 있어요. 고민에 맞는 선생님을 골라 보세요.</p>
<ul class="t-list">${items}</ul></main>`,
  });
}

export function renderTeacherPage(t, { photo = false } = {}) {
  const first = t.genres[0];
  const genres = t.genres.map(id => genreById(id)).filter(Boolean);
  const others = TEACHERS.filter(x => x.id !== t.id).slice(0, 4);
  const rawDesc = `${t.name} AI 타로 선생님(${t.title}). ${t.concept} 담당 분야는 ${genres.map(g => g.label).join('·')}이며 무료 한 줄 풀이부터 상세 풀이까지 볼 수 있어요.`;
  const desc = rawDesc.length > 148 ? rawDesc.slice(0, 145) + '...' : rawDesc;
  const faqLd = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: t.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
  const pageLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article', headline: `${t.name} 선생님 · ${t.title}`, description: desc, inLanguage: 'ko',
        mainEntityOfPage: `${BRAND.origin}/t/${t.id}`,
        author: { '@type': 'Organization', name: BRAND.name },
        publisher: { '@type': 'Organization', name: BRAND.name },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: BRAND.name, item: BRAND.origin + '/' },
          { '@type': 'ListItem', position: 2, name: '타로 선생님', item: BRAND.origin + '/t' },
          { '@type': 'ListItem', position: 3, name: `${t.name} 선생님`, item: `${BRAND.origin}/t/${t.id}` },
        ],
      },
    ],
  };
  const hello = t.hello ? `<button type="button" class="btn-ghost" data-hello="/audio/teachers/${t.id}-hello.mp3">▶ 인사 듣기</button>` : '';
  const body = `<main class="wrap t-page">
<section class="t-hero">
  ${photo ? `<img class="t-photo" src="${photoSrc(t.id)}" alt="${esc(t.name)} 선생님(AI로 만든 이미지)" width="640" height="853">` : ''}
  <div class="t-intro"><p class="eyebrow">AI 타로 선생님</p><h1>${esc(t.name)} <small>${esc(t.title)}</small></h1>
  <ul class="t-career">${t.career.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
  <p>${esc(t.concept)}</p>${hello}</div>
</section>
<section><h2>이 선생님께 물으면 좋은 순간</h2><ul class="t-moments">${t.moments.map(m => `<li>${esc(m)}</li>`).join('')}</ul></section>
<section><h2>추천 질문</h2><ul class="t-qs">${t.questions.map(q => `<li><a href="${esc(askHref(first, q))}">${esc(q)}</a></li>`).join('')}</ul></section>
<section><h2>가격</h2><ul class="t-prices">${genres.map(g => `<li><span>${esc(g.label)} · ${g.spread.length}장</span><b>${priceOf(g)}</b></li>`).join('')}</ul></section>
<section><h2>자주 묻는 질문</h2>${t.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>
<section><h2>다른 타로 선생님 보기</h2><ul class="t-qs">${others.map(o => `<li><a href="/t/${o.id}">${esc(o.name)} 선생님 · ${esc(o.title)}</a></li>`).join('')}</ul></section>
<p class="fine">${esc(t.name)} 선생님은 AI 타로 선생님이에요. 사진은 AI로 만든 이미지예요. 풀이는 결정을 돕는 참고 자료이고, 의료·법률·투자 판단을 대신하지 않아요.</p>
</main>
<div class="sticky-cta"><a class="btn" href="${esc(askHref(first))}">카드 뽑으러 가기</a></div>
${t.hello ? '<script type="module" src="/js/taro/hello.js"></script>' : ''}`;
  return page({
    title: `${t.name} 선생님 · ${t.title} | ${BRAND.name}`, path: `/t/${t.id}`, desc, body,
    head: `<script type="application/ld+json">${jsonScript(faqLd)}</script><script type="application/ld+json">${jsonScript(pageLd)}</script>`,
  });
}

// 사진은 파일이 있을 때만 보인다(정적 파일에 HEAD 로 물어본다)
export const hasPhoto = async (env, origin, id) => {
  try { return (await env.ASSETS.fetch(new Request(origin + photoSrc(id), { method: 'HEAD' }))).ok; } catch { return false; }
};

export async function handlePages(req, url, c, env) {
  if (req.method !== 'GET') return null;
  const p = url.pathname.replace(/\/$/, '') || '/';
  if (p === '/t') {
    const photos = Object.fromEntries(await Promise.all(TEACHERS.map(async t => [t.id, await hasPhoto(env, url.origin, t.id)])));
    return html(renderTeacherList({ photos }));
  }
  const m = p.match(/^\/t\/([a-z]+)$/);
  if (!m) return null;
  const t = teacherById(m[1]);
  if (!t) return html(page({ title: `찾을 수 없어요 | ${BRAND.name}`, noindex: true, body: '<main class="wrap"><h1>선생님을 찾을 수 없어요</h1><p><a href="/t">선생님 목록으로 가요</a></p></main>' }), 404);
  return html(renderTeacherPage(t, { photo: await hasPhoto(env, url.origin, t.id) }));
}
