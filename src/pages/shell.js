// 밝은 페이지(선생님·책 풀이·/my) 공용 껍데기. 의식 화면(index.html)은 쓰지 않는다.
import { BRAND } from '../brand.js';
import { analyticsHead, familyHtml } from '../../public/js/taro/family.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const won = n => `${Number(n).toLocaleString('ko-KR')}원`;
// <script> 안에 넣는 JSON: </script> 로 끊기지 않게 < 를 바꾼다
export const jsonScript = v => JSON.stringify(v).replace(/</g, '\\u003c');

export function page({ title, desc = '', path = '', body, noindex = false, head = '', css = [] }) {
  const links = ['/css/site.css', ...css].map(h => `<link rel="stylesheet" href="${h}">`).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>${desc ? `<meta name="description" content="${esc(desc)}">` : ''}
${noindex ? '<meta name="robots" content="noindex">' : `<meta name="robots" content="index,follow">\n<link rel="canonical" href="${BRAND.origin}${path}">`}
<meta name="theme-color" content="#ffffff">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&family=Noto+Serif+KR:wght@600&display=swap" rel="stylesheet">
${links}${noindex ? '' : analyticsHead()}${head}</head><body>
<header class="site-bar"><a class="site-brand" href="/">${esc(BRAND.name)}</a><nav><a href="/cards/">카드 사전</a><a href="/spreads/">배열법</a><a href="/t">선생님</a><a href="/my">내 풀이</a></nav></header>
${body}
<footer class="site-foot">${familyHtml('footer')}</footer>
<script src="/js/hit.js" defer></script></body></html>`;
}

export const html = (body, status = 200, headers = {}) =>
  new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...headers } });
