// 의식 화면: 주제·고민 넣기 → 섞기 → 부채꼴 펼치기 → N장 고르기 → 한 장씩 뒤집기.
// 상태는 ritual-state, 배치는 fan, 소리는 sound, 글자는 ritual-msg 가 맡고 여기서는 DOM만 다룬다.
// 섞기는 서버(api.start)가 정하고, 다 고르면 api.picks 로 무료 풀이를 받는다. 서버가 안 되면 로컬로 섞는다.
import { cardById } from './cards.js';
import { GENRES, ROLES, genreById } from './genres.js';
import { httpApi } from './api.js';
import { resultHtml } from './result-view.js';
import { payFor } from './pay-client.js';
import { makeDraw } from './draw.js';
import { createRitual, reduce, pickedCards } from './ritual-state.js';
import { cardSize, fanLayout, slotLayout, timings } from './fan.js';
import { createSound } from './sound.js';
import { settled, clickAfterDrag } from './guards.js';
import {
  MSG, focusText, chipParts, teacherHint, teacherHintParts, PICK_FIRST, ASK_EXAMPLES, teacherFace, teacherHello, faceAlt, HELLO_PLAY, HELLO_STOP,
  TOPIC_ASK, SIT_HEAD, Q_HEAD, CHANGE_TOPIC, ASK_FIRST, composeAsk,
} from './ritual-msg.js';
import { createHello } from './hello-player.js';
import { ASK_PATHS } from './ask-paths.js';

const BAR_H = 52;

const el = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });
const deckUrl = (deck, id) => `proto/decks/${deck}/${id}.webp`;

// genre 가 null 이면 첫 단계에서 주제를 골라야 섞을 수 있다
export function mountRitual(root, { genre = null, deck = 'night-gold', sound = createSound(), api = httpApi, owner = false, question = '', hello = createHello() } = {}) {
  let positions = [], need = 0, slots = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = timings(reduced);
  const portrait = () => root.clientWidth < root.clientHeight;
  let state, offset = 0, timers = [];
  let drawId = null, plan = null, serverP = null, readingP = null, gen = 0;
  // 섞을 때 보낸 고민(결과까지 그대로 보여 준다), 첫 단계에서 잡은 카드 더미 자리
  let asked = '', deckCy = 0, deckS = 1;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  root.innerHTML = '';
  root.style.setProperty('--flip', `${T.flip}ms`);
  // 안내: 윗줄은 주제·고민(사용자 글자라 textContent), 아랫줄은 단계 안내
  const msg = el('p', 'msg');
  msg.setAttribute('aria-live', 'polite');
  const focus = el('span', 'focus'), guide = el('span', 'guide');
  msg.append(focus, guide);
  const cta = el('button', 'cta');
  cta.type = 'button';

  const cards = Array.from({ length: 78 }, (_, i) => {
    const c = el('button', 'card');
    c.type = 'button';
    c.dataset.i = i;
    const inner = el('div', 'card-in');
    const front = el('div', 'face front');
    const img = el('img', '');
    img.alt = '';
    img.decoding = 'async';
    img.addEventListener('error', () => front.classList.add('noart'));
    img.addEventListener('load', () => front.classList.remove('noart'));
    front.append(img, el('span', 'name'));
    inner.append(el('div', 'face back'), front);
    c.append(inner);
    return c;
  });
  // 첫 단계 판: 주제 고르기(9개 중 하나는 꼭) → 상황 → 질문으로 좁혀 간다. 고민 칸에는 처음부터 바로 적어도 된다
  const intake = el('div', 'intake');
  const top = el('div', 'in-top');
  const title = el('h1', 'in-title');
  title.tabIndex = -1; // 주제를 고르면 초점을 옮겨 고른 주제를 읽어 준다
  const changeBtn = el('button', 'in-change');
  changeBtn.type = 'button';
  changeBtn.textContent = CHANGE_TOPIC;
  top.append(title, changeBtn);
  const chipBox = el('div', 'chips');
  // 눌림 상태 버튼 묶음(aria-pressed). 라디오 역할은 화살표 키 이동을 약속하므로 쓰지 않는다
  chipBox.setAttribute('role', 'group');
  chipBox.setAttribute('aria-label', '풀이 주제');
  const chips = GENRES.map(g => {
    const b = el('button', 'chip');
    b.type = 'button';
    b.dataset.g = g.id;
    const { name, note } = chipParts(g);
    const small = el('small', '');
    small.textContent = note;
    b.append(name, small);
    return b;
  });
  chipBox.append(...chips);
  // 선생님 줄: 주제를 고르면 그 주제 선생님의 얼굴과 인사 듣기 버튼이 나온다. 음성은 눌러야만 나온다
  const who = el('div', 'in-who');
  const face = el('img', 'in-face');
  face.width = 44;
  face.height = 44;
  face.decoding = 'async';
  // 그림을 못 받으면 빈 틀이나 글자 대신 그냥 숨긴다
  face.addEventListener('error', () => { face.hidden = true; });
  // 주제를 바꾸면 새 얼굴을 다 받을 때까지 자리만 두고 가린다(앞 선생님 얼굴이 새 이름 옆에 남지 않게)
  face.addEventListener('load', () => { face.style.visibility = ''; });
  const hint = el('p', 'in-hint');
  hint.setAttribute('aria-live', 'polite');
  const helloBtn = el('button', 'in-hello');
  helloBtn.type = 'button';
  who.append(face, hint, helloBtn);
  // 상황·질문 칩(주제를 고른 뒤): 고르면 그 문장이 고민 칸에 들어간다
  const group = (head, text, cls) => {
    const h = el('p', 'in-head');
    h.id = head;
    h.textContent = text;
    const box = el('div', `in-opts ${cls}`);
    box.setAttribute('role', 'group');
    box.setAttribute('aria-labelledby', head);
    return [h, box];
  };
  const [sitHead, sitBox] = group('in-sit-head', SIT_HEAD, 'in-sits');
  const [qHead, qBox] = group('in-q-head', Q_HEAD, 'in-qs');
  const ask = el('textarea', 'ask');
  ask.maxLength = 500;
  ask.rows = 2;
  ask.setAttribute('aria-label', '고민(비워도 돼요)');
  ask.value = [...String(question)].slice(0, 500).join('');
  intake.append(top, chipBox, who, sitHead, sitBox, qHead, qBox, ask);
  const panel = el('section', 'result');
  panel.setAttribute('aria-live', 'polite');
  root.append(...cards, msg, intake, cta, panel);

  // 좁혀 가기 상태: 고른 상황·질문, 칩이 고민 칸에 넣은 글(auto), 주제를 다시 고르는 중인지(browsing)
  let sit = null, pick = null, auto = '', browsing = false;
  const sits = () => (genre && ASK_PATHS[genre.id]) || [];
  const opt = (kind, i, text) => {
    const b = el('button', 'opt');
    b.type = 'button';
    b.dataset.kind = kind;
    b.dataset.i = i;
    b.textContent = text;
    return b;
  };
  // 칩이 넣은 글만 바꾸고 사람이 적은 말은 남긴다
  function setAuto(next) {
    ask.value = composeAsk(ask.value, auto, next);
    auto = next;
  }
  const buildQs = () => qBox.replaceChildren(...(sit ? sit.questions : []).map((q, i) => opt('q', i, q)));

  // 주제를 고르기 전(또는 주제 바꾸기 중)에는 주제 9개를, 고른 뒤에는 상황·질문을 보인다
  function paintIntake() {
    const grid = !genre || browsing;
    title.textContent = grid ? TOPIC_ASK : genre.label;
    changeBtn.hidden = grid;
    chipBox.hidden = !grid;
    sitHead.hidden = sitBox.hidden = grid || !sitBox.childElementCount;
    qHead.hidden = qBox.hidden = grid || !qBox.childElementCount;
    for (const b of sitBox.children) b.setAttribute('aria-pressed', String(sits()[+b.dataset.i] === sit));
    for (const b of qBox.children) b.setAttribute('aria-pressed', String(sit?.questions[+b.dataset.i] === pick));
  }

  function pickSit(i) {
    const s = sits()[i];
    if (!s || s === sit) return;
    sit = s;
    pick = null;
    setAuto(s.say);
    buildQs();
    render();
  }

  function pickQ(i) {
    const q = sit?.questions[i];
    if (!q || q === pick) return;
    pick = q;
    setAuto(`${sit.say} ${q}`);
    render();
    // 질문이 든 고민 칸과 섞기 버튼이 보이게 한다(덧붙여 적거나 바로 섞을 수 있게)
    cta.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }

  // 주제를 고르면 그 주제의 배열 자리로 바꾸고 첫 단계로 돌아간다(고민 칸에서 사람이 적은 말은 그대로)
  function setGenre(g) {
    // 주제 바꾸기에서 같은 주제를 다시 고르면 고른 상황·질문을 그대로 두고 돌아간다
    if (g && g === genre && browsing) {
      browsing = false;
      return render();
    }
    genre = g;
    browsing = false;
    sit = null;
    pick = null;
    setAuto('');
    sitBox.replaceChildren(...sits().map((s, i) => opt('sit', i, s.label)));
    buildQs();
    positions = g ? g.spread.map(r => ROLES[r].label) : [];
    need = positions.length;
    slots.forEach(s => s.remove());
    slots = positions.map(() => {
      const s = el('div', 'slot');
      s.append(el('span', 'slot-label'));
      return s;
    });
    root.prepend(...slots);
    chips.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.g === g?.id)));
    if (g) {
      // 이름 줄(굵게)과 설명 줄로 끊는다. 읽히는 글자는 한 문장 그대로다
      const [first, second] = teacherHintParts(g);
      const b = el('b', '');
      b.textContent = first;
      hint.replaceChildren(b, ' ', second);
    } else hint.textContent = teacherHint(null);
    hint.classList.remove('warn');
    // 주제가 바뀌면 나오던 인사는 멈추고, 새 선생님 얼굴과 버튼으로 바꾼다
    hello.stop();
    who.classList.toggle('on', !!g);
    face.hidden = helloBtn.hidden = !g;
    helloBtn.textContent = HELLO_PLAY;
    if (g) {
      if (face.getAttribute('src') !== teacherFace(g)) face.style.visibility = 'hidden';
      face.alt = faceAlt(g);
      face.src = teacherFace(g);
    }
    ask.placeholder = g ? ASK_EXAMPLES[g.id] : ASK_FIRST;
    cta.setAttribute('aria-disabled', String(!g));
    reset();
  }

  function setDeck(d) {
    deck = d;
    root.dataset.deck = d;
    // 절대 주소로 넣어야 CSS 파일 기준 상대 경로로 잘못 풀리지 않는다
    root.style.setProperty('--back-img', `url("${new URL(deckUrl(d, 'back'), document.baseURI).href}")`);
    for (const { slot, id } of pickedCards(state)) cards[state.picked[slot]].querySelector('img').src = deckUrl(d, id);
  }

  function reset() {
    // 마지막 카드를 뒤집자마자 다시 뽑으면 음악을 끄는 타이머도 함께 지워지므로 여기서 끈다(안 나는 중이면 아무 일 없음)
    sound.fadeOut(600);
    timers.forEach(clearTimeout);
    timers = [];
    state = createRitual({ need, draw: makeDraw() });
    offset = 0;
    gen++;
    drawId = null; plan = null; serverP = null; readingP = null;
    panel.hidden = true;
    panel.innerHTML = '';
    pickedAt.clear();
    cards.forEach((c, i) => {
      c.className = 'card';
      c.style.zIndex = '';
      c.style.setProperty('--delay', '0s');
      c.setAttribute('aria-label', `${i + 1}번째 덮인 카드`);
      c.tabIndex = -1;
      const front = c.querySelector('.front');
      front.className = 'face front';
      front.querySelector('img').removeAttribute('src');
      front.querySelector('.name').textContent = '';
    });
    slots.forEach((s, i) => { s.querySelector('.slot-label').innerHTML = positions[i]; });
    cta.textContent = '카드 섞기';
    render();
  }

  function render() {
    const still = root.classList.contains('dragging');
    const idle = state.phase === 'idle';
    root.className = `ritual ${state.phase}${still ? ' dragging' : ''}`;
    focus.textContent = focusText(genre, asked);
    guide.innerHTML = MSG[state.phase](state);
    msg.hidden = idle;
    // 결과 판이 열리면 고민은 판 맨 위에 있으니 윗줄을 접어 카드 자리를 넓힌다
    focus.hidden = !panel.hidden;
    intake.hidden = !idle;
    cta.hidden = !(idle || (state.phase === 'done' && panel.hidden));
    // 숨긴 버튼과 아직 고를 수 없는 카드 더미 78장은 화면 낭독기와 Tab 에서 뺀다
    cta.tabIndex = cta.hidden ? -1 : 0;
    cta.setAttribute('aria-hidden', String(cta.hidden));
    const pile = idle || state.phase === 'shuffling';
    cards.forEach(c => c.setAttribute('aria-hidden', String(pile)));
    if (idle) paintIntake();
    layout();
  }

  function place(c, x, y, rot, s, w, h) {
    c.style.setProperty('--x', `${x - w / 2}px`);
    c.style.setProperty('--y', `${y - h / 2}px`);
    c.style.setProperty('--r', `${rot}deg`);
    c.style.setProperty('--s', s);
  }

  function layout() {
    const vw = root.clientWidth, vh = root.clientHeight;
    const { w, h } = cardSize(vw, vh);
    const r = Math.hypot(w, h) / 2;
    cards.forEach(c => { c.style.width = `${w}px`; c.style.height = `${h}px`; });

    if (state.phase === 'idle' || state.phase === 'shuffling') {
      // 첫 단계: 카드 더미 · 주제와 고민 판 · 섞기 버튼을 한 줄로 쌓아 가운데 둔다. 화면이 낮으면 더미를 줄인다.
      // 그래도 안 들어가면(가로로 든 휴대폰, 자판이 올라온 화면) 첫 단계만 세로로 넘겨 본다(.ritual.idle).
      // 섞는 동안은 더미가 튀지 않게 첫 단계에서 잡은 자리를 그대로 쓴다(riffle 이 --x/--y 를 바로 읽는다).
      if (state.phase === 'idle') {
        const GAP = 14, CTA_H = 52, ih = intake.offsetHeight;
        const rest = ih + GAP * 2 + CTA_H, room = vh - BAR_H - 16;
        deckS = Math.max(0.4, Math.min(1, (room - rest) / h));
        const top = Math.max(BAR_H + 8, (vh - (h * deckS + rest)) / 2);
        deckCy = top + (h * deckS) / 2;
        const ctaTop = top + h * deckS + GAP + ih + GAP;
        intake.style.top = `${top + h * deckS + GAP}px`;
        cta.style.top = `${ctaTop}px`;
        // 넘겨 볼 때 버튼 아래 여백이 남게 끝자리를 알려 준다(.ritual.idle::after)
        root.style.setProperty('--idle-end', `${ctaTop + CTA_H}px`);
      }
      cards.forEach((c, i) => {
        c.classList.remove('off');
        place(c, vw / 2, deckCy - i * 0.25 * deckS, ((i * 37) % 7) - 3, deckS, w, h);
      });
      msg.style.top = `${deckCy + (h * deckS) / 2 + 40}px`;
      slots.forEach(s => { s.style.opacity = '0'; s.style.visibility = 'hidden'; });
      return;
    }

    const picking = state.phase === 'picking';
    const rest = cards.filter(c => !state.picked.includes(+c.dataset.i));
    // 결과 판이 열리면 카드 자리를 판 위쪽 남은 공간으로 줄여 올린다
    let bottom = panel.hidden ? vh - 96 : vh - panel.offsetHeight - 12;
    if (picking) {
      const fan = fanLayout({ count: rest.length, viewW: vw, viewH: vh, offset });
      const vis = fan.filter(p => !p.hidden);
      bottom = Math.min(...vis.map(p => p.y)) - r - 10;
      rest.forEach((c, k) => {
        const p = fan[k];
        c.classList.toggle('off', !!p.hidden);
        c.tabIndex = p.hidden ? -1 : 0;
        place(c, p.x, p.y, p.rot, 1, w, h);
      });
    }
    msg.style.top = `${BAR_H + 10}px`;
    cta.style.top = `${vh - 76}px`;

    // 안내가 두 줄(주제·고민 + 단계 안내)이라 그 아래부터 자리를 놓는다
    const top = BAR_H + 10 + msg.offsetHeight + 12;
    const { w: sw, h: sh, centers } = slotLayout({ need, viewW: vw, top, bottom });
    slots.forEach((s, i) => {
      const c = centers[i];
      s.classList.toggle('narrow', sw < 80);
      Object.assign(s.style, { opacity: '1', visibility: 'visible', left: `${c.x - sw / 2}px`, top: `${c.y - sh / 2}px`, width: `${sw}px`, height: `${sh}px` });
    });
    state.picked.forEach((idx, slot) => {
      const c = centers[slot];
      place(cards[idx], c.x, c.y, 0, sw / w, w, h);
    });
  }

  // 펼친 부채꼴을 좌우로 밀어 돌리기(세로 화면)
  function fanStep() {
    const f = fanLayout({ count: 78 - state.picked.length, viewW: root.clientWidth, viewH: root.clientHeight });
    return f.length > 1 ? f[1].rot - f[0].rot : 0;
  }
  function clampOffset(v) {
    const step = fanStep(), n = 78 - state.picked.length;
    const max = Math.max(0, (step * (n - 1) - step * 25) / 2);
    return Math.max(-max, Math.min(max, v));
  }
  let drag = null, dragEndAt = -Infinity;
  const pickedAt = new Map();
  function onDown(e) {
    if (state.phase !== 'picking' || !portrait()) return;
    drag = { x: e.clientX, off: offset, moved: false };
  }
  function onMove(e) {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 8) return;
    drag.moved = true;
    root.classList.add('dragging');
    offset = clampOffset(drag.off + dx * ((fanStep() * 25) / root.clientWidth));
    layout();
  }
  function onUp() {
    if (!drag) return;
    if (drag.moved) dragEndAt = performance.now();
    drag = null;
    root.classList.remove('dragging');
  }
  function onWheel(e) {
    if (state.phase !== 'picking' || !portrait()) return;
    offset = clampOffset(offset - (e.deltaY + e.deltaX) * 0.05);
    layout();
  }

  function dispatch(action) {
    const prev = state;
    state = reduce(state, action);
    return state !== prev;
  }

  // 상세 풀이 결제: 버튼을 잠그고 주문을 만든 뒤 결제창(또는 테스트 결제)으로. 실패하면 버튼 아래에 이유를 보여 준다
  async function startPayment(btn) {
    if (btn.disabled) return;
    const label = btn.textContent, msg = panel.querySelector('[data-pay-msg]');
    btn.disabled = true;
    btn.textContent = '결제를 여는 중이에요…';
    if (msg) msg.textContent = '';
    try {
      await payFor(() => api.order(btn.dataset.order), { api, genre: genre.id });
    } catch (err) {
      btn.disabled = false;
      btn.textContent = label;
      if (msg) msg.textContent = err?.message && !/^\/api\//.test(err.message) ? err.message : '결제를 열지 못했어요. 잠시 뒤 다시 눌러 주세요.';
    }
  }

  // '다시 뽑기' 직후 같은 자리에 온 '카드 섞기'를 두 번 탭으로 누르지 않게 시각을 남긴다
  let againAt = -Infinity;
  function again() {
    againAt = performance.now();
    reset();
  }

  function startRitual() {
    if (clickAfterDrag(againAt, performance.now())) return;
    if (!genre) {
      // 주제를 안 고르고 누르면 안내 글자를 바꿔 눈에 띄게 한다(글자가 바뀌어야 다시 읽어 준다)
      hint.textContent = PICK_FIRST;
      hint.classList.add('warn');
      return chips[0].focus();
    }
    if (!dispatch({ type: 'shuffle' })) return;
    const my = gen;
    asked = ask.value.trim();
    ask.blur();
    hello.stop(); // 섞기 음악과 겹치지 않게
    root.scrollTop = 0;
    // 서버가 정한 순서로 바꿔 끼운다. 실패하면 처음 만든 로컬 순서를 그대로 쓴다
    serverP = api.start(genre.id, asked).then(d => {
      if (my !== gen || state.phase !== 'shuffling') return;
      drawId = d.id; plan = d.plan || null;
      state = { ...state, draw: { order: d.order } };
    }).catch(() => {});
    sound.start().then(() => sound.sfx('shuffle'), () => {});
    cards.forEach((c, i) => {
      const { w } = cardSize(root.clientWidth, root.clientHeight);
      c.style.setProperty('--dx', `${(i % 2 ? 1 : -1) * w * 0.7}px`);
      c.style.setProperty('--dr', `${(i % 2 ? 1 : -1) * 6}deg`);
      c.style.setProperty('--delay', `${((i * 53) % 13) / 100}s`);
    });
    render();
    later(() => serverP.then(() => {
      if (my !== gen) return;
      dispatch({ type: 'spread' });
      sound.sfx('spread');
      cards.forEach((c, i) => c.style.setProperty('--delay', `${(reduced ? 0 : i * 6) / 1000}s`));
      render();
      later(() => cards.forEach(c => c.style.setProperty('--delay', '0s')), 600 + 78 * 6);
    }), T.shuffle);
  }

  function onCardClick(c) {
    if (clickAfterDrag(dragEndAt, performance.now())) return;
    const i = +c.dataset.i;
    const slot = state.picked.indexOf(i);
    // 자리로 날아가는 중인 카드의 두 번째 탭(빠른 두 번 탭)은 되돌리기·뒤집기로 치지 않는다
    if (slot >= 0 && !settled(pickedAt.get(i) ?? -Infinity, performance.now(), T.flyTo)) return;
    if (state.phase === 'picking' && slot >= 0) {
      dispatch({ type: 'unpick', slot });
      c.classList.remove('picked');
      c.style.zIndex = '';
      c.querySelector('img').removeAttribute('src');
      return render();
    }
    if (state.phase === 'picking') {
      if (!dispatch({ type: 'pick', index: i })) return;
      const { id } = state.draw.order[i];
      c.classList.add('picked');
      pickedAt.set(i, performance.now());
      c.style.setProperty('--fly', `${T.flyTo}ms`);
      c.style.zIndex = String(100 + state.picked.length);
      c.querySelector('img').src = deckUrl(deck, id);
      sound.sfx('pick');
      render();
      if (state.phase === 'reveal') {
        cards.forEach(x => { if (x.classList.contains('picked')) x.tabIndex = 0; });
        state.picked.forEach((idx, s) => cards[idx].setAttribute('aria-label', `${positions[s]} 자리 카드 뒤집기`));
        readingP = drawId ? api.picks(drawId, state.picked).catch(() => null) : Promise.resolve(null);
      }
      return;
    }
    if (state.phase === 'reveal' && slot >= 0) {
      if (!dispatch({ type: 'flip', slot })) return;
      const { id, reversed } = state.draw.order[i];
      const card = cardById(id);
      const front = c.querySelector('.front');
      front.classList.toggle('rev', reversed);
      front.querySelector('.name').textContent = card.ko;
      c.classList.add('flipped');
      c.classList.toggle('major', card.arcana === 'major');
      c.setAttribute('aria-label', `${positions[slot]}: ${card.ko} ${reversed ? '역방향' : '정방향'}`);
      sound.sfx(card.arcana === 'major' ? 'major' : 'flip');
      // 좁은 자리(10장 등)는 자리 이름을 빼고 카드 이름·방향만 보여 준다(겹침 방지)
      const dir = reversed ? '역방향' : '정방향';
      slots[slot].querySelector('.slot-label').innerHTML = `<b>${card.ko}</b><span class="${reversed ? 'rev' : ''}">${
        slots[slot].classList.contains('narrow') ? dir : `${positions[slot]} · ${dir}`}</span>`;
      if (state.phase === 'done') {
        cta.textContent = '다시 뽑기';
        later(() => sound.fadeOut(), T.flip);
        const my = gen;
        later(() => readingP.then(reading => {
          if (my !== gen) return;
          panel.innerHTML = resultHtml({ reading, genre, plan, owner: typeof owner === 'function' ? owner() : owner, drawId, question: asked });
          panel.hidden = false;
          render();
          panel.scrollTop = 0;
        }), T.flip + 200);
      }
      render();
    }
  }

  const onClick = e => {
    if (e.target.closest('.cta')) return state.phase === 'done' ? again() : startRitual();
    if (e.target.closest('.again')) return again();
    // '다시 뽑기'를 두 번 탭했을 때 같은 자리에 온 첫 단계 버튼(주제·상황·질문·인사)이 눌리지 않게
    if (e.target.closest('.intake') && clickAfterDrag(againAt, performance.now())) return;
    const chip = e.target.closest('.chip');
    if (chip) {
      setGenre(genreById(chip.dataset.g));
      return title.focus();
    }
    const o = e.target.closest('.opt');
    if (o) return o.dataset.kind === 'sit' ? pickSit(+o.dataset.i) : pickQ(+o.dataset.i);
    if (e.target.closest('.in-change')) {
      browsing = true;
      render();
      return (chips.find(c => c.dataset.g === genre?.id) || chips[0]).focus();
    }
    if (e.target.closest('.in-hello')) {
      return hello.toggle(teacherHello(genre), playing => { helloBtn.textContent = playing ? HELLO_STOP : HELLO_PLAY; });
    }
    const pay = e.target.closest('.paid[data-order]');
    if (pay) return startPayment(pay);
    if (e.target.closest('.result, .intake')) return;
    const c = e.target.closest('.card');
    if (c) onCardClick(c);
  };
  const onResize = () => {
    layout();
    // 자판이 올라와 화면이 낮아지면 적고 있던 고민 칸을 다시 보이게 한다
    if (document.activeElement === ask) ask.scrollIntoView({ block: 'nearest' });
  };

  root.addEventListener('click', onClick);
  root.addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onUp);
  root.addEventListener('wheel', onWheel, { passive: true });
  addEventListener('resize', onResize);

  // 첫 배치는 애니메이션 없이 제자리에 둔다
  root.classList.add('dragging');
  setGenre(genre);
  setDeck(deck);
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('dragging')));

  return {
    setDeck,
    active: () => ['shuffling', 'picking', 'reveal'].includes(state.phase),
    // 소리 끄기를 누르면 나오던 인사도 멈춘다
    stopHello: () => hello.stop(),
    destroy() {
      hello.stop();
      timers.forEach(clearTimeout);
      root.removeEventListener('click', onClick);
      root.removeEventListener('pointerdown', onDown);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp);
      removeEventListener('pointercancel', onUp);
      root.removeEventListener('wheel', onWheel);
      removeEventListener('resize', onResize);
      root.innerHTML = '';
    },
  };
}
