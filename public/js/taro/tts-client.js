// 풀이 장마다 듣기: '이 장 듣기'를 누르면 그 장을 선생님 목소리(서버 낭독)로 문단마다 받아 이어 튼다. 다음 문단은 미리 받는다.
// 서버를 못 쓰면(키 없음 503·오류) 기기 음성(Web Speech, ko-KR)으로 읽는다. 속도 0.8~2배는 기억한다. 사주 pinda-tts.js 를 줄여 옮겼다.
const D = document, S = window.speechSynthesis;
const data = JSON.parse(D.getElementById('reading-data')?.textContent || 'null');
const webOk = !!(S && window.SpeechSynthesisUtterance);
let srv = !!data;
const bars = [...D.querySelectorAll('[data-tts]')];
const RATES = ['0.8', '1', '1.25', '1.5', '2'], RK = 'taro_tts_rate';
let rate = 1;
try { rate = Number(localStorage.getItem(RK)) || 1; } catch {}
let tok = 0, cur = null, q = [], ix = 0, nowEl = null, au = null;
const memo = {};
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

// 긴 문단은 문장 끝에서 잘라 max 자 안팎 조각으로 읽는다
function parts(t, max) {
  const out = [];
  let c = '';
  for (const s of t.match(/[^.!?…]+[.!?…]*["”’')\]]*\s*/g) || [t]) {
    if (c && c.length + s.length > max) { out.push(c.trim()); c = ''; }
    c += s;
  }
  if (c.trim()) out.push(c.trim());
  return out;
}
// 읽을 것: 장 제목과 본문 문단. 선생님 이름표·카드 그림·듣기 막대는 뺀다
function queueOf(sec) {
  const out = [{ el: null, t: sec.dataset.title || '' }];
  for (const el of sec.querySelectorAll('p, blockquote')) {
    if (el.closest('[data-tts], .b-teacher, .b-cards')) continue;
    const t = el.textContent.replace(/\s+/g, ' ').trim();
    if (t.length >= 2) for (const p of parts(t, srv ? 280 : 110)) out.push({ el, t: p });
  }
  return out.filter(x => x.t);
}
function mark(el) {
  if (nowEl === el) return;
  nowEl?.classList.remove('tts-now');
  nowEl = el;
  if (el) { el.classList.add('tts-now'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
function setBtn(bar, on, wait) {
  bar.classList.toggle('on', on);
  const b = bar.querySelector('[data-tts-play]');
  b.textContent = !on ? '🔊 이 장 듣기' : wait ? '⏳ 목소리 준비 중…' : '⏹ 멈추기';
  b.setAttribute('aria-pressed', String(on));
}
const audio = () => (au ||= Object.assign(new Audio(), { preload: 'auto' }));
function fetchPart(i) {
  const t = q[i]?.t;
  if (!t || !srv) return null;
  memo[t] ||= fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ orderId: data.orderId, k: data.key, text: t }) })
    .then(r => { if (!r.ok) { if (r.status === 503) srv = false; throw Object.assign(new Error('tts'), { status: r.status }); } return r.blob(); })
    .then(b => URL.createObjectURL(b));
  memo[t].catch(() => { delete memo[t]; });
  return memo[t];
}
function stop() {
  tok++;
  S?.cancel();
  mark(null);
  if (au) { au.onended = au.onerror = null; au.pause(); }
  if (cur) setBtn(cur, false);
  cur = null;
}
function webSay(ps, k, my, next) {
  if (my !== tok) return;
  if (k >= ps.length) return next();
  const u = new SpeechSynthesisUtterance(ps[k]);
  u.lang = 'ko-KR';
  u.rate = rate;
  const v = (S.getVoices() || []).find(x => /^ko/i.test(x.lang));
  if (v) u.voice = v;
  u.onend = () => webSay(ps, k + 1, my, next);
  u.onerror = ev => { if (my === tok && !['interrupted', 'canceled'].includes(ev.error)) stop(); };
  window.__ttsKeep = u;   // 일부 브라우저는 변수에 없는 낭독을 중간에 버린다
  S.speak(u);
}
const webOr = (t, my, next) => (webOk ? webSay(parts(t, 110), 0, my, next) : next());
function step(my) {
  if (my !== tok) return;
  if (ix >= q.length) return stop();
  const it = q[ix], bar = cur, next = () => { if (my === tok) { ix++; step(my); } };
  mark(it.el);
  if (!srv) return webOr(it.t, my, next);
  const p = fetchPart(ix);
  fetchPart(ix + 1);
  const waitT = setTimeout(() => { if (my === tok) setBtn(bar, true, true); }, 300);
  p.then(url => {
    clearTimeout(waitT);
    if (my !== tok) return;
    setBtn(bar, true);
    const a = audio(), fail = () => { if (my === tok) { a.onended = a.onerror = null; webOr(it.t, my, next); } };
    a.onended = next;
    a.onerror = fail;
    a.src = url;
    a.defaultPlaybackRate = a.playbackRate = rate;
    a.play().catch(e => { if (e?.name !== 'AbortError') fail(); });
  }, e => { clearTimeout(waitT); if (my !== tok) return; setBtn(bar, true); if (e?.status === 403) next(); else webOr(it.t, my, next); });
}
function play(bar) {
  stop();
  q = queueOf(bar.closest('[data-page]'));
  if (!q.length) return;
  cur = bar; ix = 0;
  setBtn(bar, true);
  // 누른 순간에 소리를 열어 둔다(휴대폰은 나중의 재생을 막는다)
  if (srv) { const a = audio(); a.src = SILENT; a.play().catch(() => {}); }
  const my = ++tok;
  setTimeout(() => step(my), 60);
}

if (data && (srv || webOk)) {
  for (const bar of bars) {
    bar.className = 'b-tts';
    bar.innerHTML = `<button type="button" data-tts-play aria-pressed="false">🔊 이 장 듣기</button>
<label>빠르기 <select data-tts-rate>${RATES.map(r => `<option value="${r}">${r}배</option>`).join('')}</select></label>`;
    bar.querySelector('[data-tts-rate]').value = RATES.includes(String(rate)) ? String(rate) : '1';
    bar.hidden = false;
  }
  D.addEventListener('click', ev => {
    const b = ev.target.closest?.('[data-tts-play]');
    if (b) { const bar = b.closest('[data-tts]'); return cur === bar ? stop() : play(bar); }
    // 사람이 장을 넘기면 읽기를 멈춘다
    if (cur && ev.target.closest?.('[data-prev], [data-next], [data-toc] a, [data-all]')) stop();
  }, true);
  D.addEventListener('change', ev => {
    if (!ev.target.matches?.('[data-tts-rate]')) return;
    rate = Number(ev.target.value) || 1;
    try { localStorage.setItem(RK, String(rate)); } catch {}
    for (const b of bars) b.querySelector('[data-tts-rate]').value = String(rate);
    if (au && !au.paused) { au.defaultPlaybackRate = au.playbackRate = rate; return; }
    if (cur) { const my = ++tok; S?.cancel(); setTimeout(() => step(my), 60); }
  });
  window.addEventListener('pagehide', stop);
}
