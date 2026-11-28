// 결제한 풀이 책 화면: 한 장씩 넘겨 본다. 사주 pinda-poster.js "결과: 책장 넘김"을 줄여 옮겼다.
// 자바스크립트가 없으면 모든 장이 세로로 보인다(책 모드는 이 파일이 켠다).

// 순수 넘김 상태: 0 ~ count-1 에서 멈춘다
export function bookNav(count) {
  let index = 0;
  const go = i => { if (Number.isInteger(i) && i >= 0 && i < count) index = i; return index; };
  return { go, next: () => go(index + 1), prev: () => go(index - 1), get index() { return index; } };
}

export function mountBook(doc = document) {
  const book = doc.querySelector('[data-book]');
  if (!book) return null;
  const toc = doc.querySelector('[data-toc]');
  let pages = [...book.querySelectorAll('[data-page]')], nav = bookNav(pages.length), all = false;
  const bar = doc.createElement('div');
  bar.className = 'b-bar';
  bar.innerHTML = '<button type="button" data-prev aria-label="이전 장">◀</button><span data-pos aria-live="polite"></span><button type="button" data-next aria-label="다음 장">▶</button><button type="button" class="b-all" data-all aria-pressed="false">전체 보기</button>';
  book.after(bar);
  const $ = s => bar.querySelector(s);
  doc.body.classList.add('book-on');

  function show(i, { scroll = true } = {}) {
    nav.go(i);
    const k = nav.index;
    pages.forEach((p, j) => p.classList.toggle('is-on', j === k));
    $('[data-pos]').textContent = `${k + 1} / ${pages.length} · ${pages[k]?.dataset.title || ''}`;
    $('[data-prev]').disabled = k === 0;
    $('[data-next]').disabled = k === pages.length - 1;
    toc?.querySelectorAll('a').forEach((a, j) => a.toggleAttribute('aria-current', j === k));
    try { history.replaceState(null, '', `#p${k + 1}`); } catch {}
    if (scroll && !all) book.scrollIntoView({ block: 'start' });
  }
  const go = i => {
    if (all) pages[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else show(i);
  };

  $('[data-prev]').addEventListener('click', () => show(nav.index - 1));
  $('[data-next]').addEventListener('click', () => show(nav.index + 1));
  $('[data-all]').addEventListener('click', e => {
    all = !all;
    doc.body.classList.toggle('book-all', all);
    e.currentTarget.setAttribute('aria-pressed', String(all));
    e.currentTarget.textContent = all ? '책장으로 보기' : '전체 보기';
    if (!all) show(nav.index);
  });
  toc?.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#p"]');
    if (!a) return;
    e.preventDefault();
    go(Number(a.getAttribute('href').slice(2)) - 1);
  });
  doc.addEventListener('keydown', e => {
    if (all || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '')) return;
    if (e.key === 'ArrowRight') show(nav.index + 1);
    else if (e.key === 'ArrowLeft') show(nav.index - 1);
  });
  // 가로로 40px 넘게 밀면 넘긴다(세로 스크롤은 그대로)
  let sx = 0, sy = 0;
  book.addEventListener('touchstart', e => { const t = e.changedTouches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
  book.addEventListener('touchend', e => {
    if (all) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5) show(nav.index + (dx < 0 ? 1 : -1));
  }, { passive: true });

  const m = location.hash.match(/^#p(\d+)$/);
  show(m ? Number(m[1]) - 1 : 0, { scroll: false });
  // 질문 답변처럼 장이 늘어나면 다시 센다
  const refresh = (to = nav.index) => { pages = [...book.querySelectorAll('[data-page]')]; const k = nav.index; nav = bookNav(pages.length); nav.go(k); show(to); };
  return { go, refresh, get index() { return nav.index; } };
}

if (typeof document !== 'undefined') window.__book = mountBook(document);
