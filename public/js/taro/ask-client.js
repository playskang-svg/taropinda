// "✍ ○○ 선생님께 질문" 떠 있는 버튼과 질문 판. 답은 책 끝 "선생님 답변" 장으로 붙는다(사주 askFab 을 줄여 옮김).
import { teacherById } from './teachers.js';

const D = document;
const data = JSON.parse(D.getElementById('reading-data')?.textContent || 'null');
const MAX = 300;
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function mount() {
  const t = teacherById(data.teacherId);
  if (!t) return;
  let left = data.ask.left;
  const fab = D.createElement('button');
  fab.type = 'button';
  fab.className = 'ask-fab';
  const paintFab = () => { fab.textContent = left > 0 ? `✍ ${t.name} 선생님께 질문 · 남은 ${left}개` : `✍ ${t.name} 선생님 답변 보기`; };
  paintFab();

  const panel = D.createElement('div');
  panel.className = 'ask-panel';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', `${t.name} 선생님께 질문`);
  panel.innerHTML = `<div class="ask-box"><button type="button" class="ask-x" aria-label="닫기">×</button>
<h2>${esc(t.name)} 선생님께 질문</h2><p class="ask-help">이 풀이의 카드로 궁금한 점을 하나 물어볼 수 있어요. 답은 풀이 끝에 남아요.</p>
<ul class="ask-chips">${t.questions.map(q => `<li><button type="button">${esc(q)}</button></li>`).join('')}</ul>
<textarea maxlength="${MAX}" rows="4" placeholder="궁금한 점을 적어 주세요" aria-label="질문"></textarea>
<div class="ask-row"><span class="ask-n">0 / ${MAX}</span><button type="button" class="btn ask-send">질문 보내기</button></div>
<p class="ask-msg" role="status"></p></div>`;
  D.body.append(fab, panel);
  const ta = panel.querySelector('textarea'), send = panel.querySelector('.ask-send'), msg = panel.querySelector('.ask-msg'), n = panel.querySelector('.ask-n');
  const count = () => { n.textContent = `${[...ta.value].length} / ${MAX}`; };
  const close = () => { panel.hidden = true; fab.hidden = false; };

  fab.addEventListener('click', () => {
    // 질문을 다 썼으면 답변 장으로 간다
    if (left <= 0) { const pages = D.querySelectorAll('[data-page]'); window.__book?.go(pages.length - 1); return; }
    panel.hidden = false; fab.hidden = true; ta.focus();
  });
  panel.querySelector('.ask-x').addEventListener('click', close);
  panel.addEventListener('click', e => { if (e.target === panel) close(); });
  panel.querySelector('.ask-chips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { ta.value = b.textContent; count(); } });
  ta.addEventListener('input', count);

  send.addEventListener('click', async () => {
    const q = ta.value.trim();
    if ([...q].length < 2) { msg.textContent = '질문을 두 글자 이상 적어 주세요.'; return; }
    send.disabled = true;
    send.textContent = `${t.name} 선생님이 답을 쓰는 중이에요…`;
    msg.textContent = '';
    try {
      const r = await fetch(`/api/reading/${encodeURIComponent(data.orderId)}/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ k: data.key, q }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || '잠시 뒤 다시 보내 주세요.');
      left = j.left;
      addAnswer(t, j);
      close();
      paintFab();
    } catch (err) {
      msg.textContent = err.message;
    } finally {
      send.disabled = false;
      send.textContent = '질문 보내기';
    }
  });
}

// 답변 장을 책 끝에 붙이고 그 장으로 넘긴다(이미 있으면 그 장에 이어 붙임)
function addAnswer(t, { q, a }) {
  const book = D.querySelector('[data-book]');
  let sec = book.querySelector('[data-page][data-answers]');
  if (!sec) {
    const i = book.querySelectorAll('[data-page]').length + 1, title = `${t.name} 선생님 답변`;
    sec = D.createElement('section');
    sec.setAttribute('data-page', '');
    sec.setAttribute('data-answers', '');
    sec.id = `p${i}`;
    sec.dataset.title = title;
    sec.innerHTML = `<h2>${esc(title)}</h2>`;
    book.append(sec);
    D.querySelector('[data-toc] ol')?.insertAdjacentHTML('beforeend', `<li><a href="#p${i}">${esc(title)}</a></li>`);
  }
  sec.insertAdjacentHTML('beforeend', `<blockquote class="b-q">${esc(q)}</blockquote>${String(a).split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join('')}`);
  const pages = book.querySelectorAll('[data-page]');
  window.__book?.refresh(pages.length - 1);
}

if (data?.ask) mount();
