// 의식 화면: 섞기 → 부채꼴 펼치기 → N장 고르기 → 한 장씩 뒤집기.
// 상태는 ritual-state, 배치는 fan, 소리는 sound가 맡고 여기서는 DOM만 다룬다.
// 섞기는 서버(api.start)가 정하고, 다 고르면 api.picks 로 무료 풀이를 받는다. 서버가 안 되면 로컬로 섞는다.
import { cardById } from './cards.js';
import { ROLES } from './genres.js';
import { httpApi } from './api.js';
import { resultHtml } from './result-view.js';
import { openPayment } from './pay-client.js';
import { makeDraw } from './draw.js';
import { createRitual, reduce, pickedCards } from './ritual-state.js';
import { cardSize, fanLayout, slotLayout, timings } from './fan.js';
import { createSound } from './sound.js';
import { settled, clickAfterDrag } from './guards.js';

const BAR_H = 52;
const MSG = {
  idle: () => '마음속으로 질문을 한 번 더 떠올려 주세요.',
  shuffling: () => '카드를 섞고 있어요…',
  picking: s => `끌리는 카드를 <em>${s.need}장</em> 고르세요 (${s.picked.length}/${s.need})`,
  reveal: () => '한 장씩 뒤집어 보세요',
  done: () => '카드가 모두 열렸어요',
};

const el = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });
const deckUrl = (deck, id) => `proto/decks/${deck}/${id}.webp`;

export function mountRitual(root, { genre, deck = 'night-gold', sound = createSound(), api = httpApi, owner = false, question = '' } = {}) {
  const positions = genre.spread.map(r => ROLES[r].label);
  const need = positions.length;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = timings(reduced);
  const portrait = () => root.clientWidth < root.clientHeight;
  let state, offset = 0, timers = [];
  let drawId = null, plan = null, serverP = null, readingP = null, gen = 0;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  root.innerHTML = '';
  root.style.setProperty('--flip', `${T.flip}ms`);
  const msg = el('p', 'msg');
  msg.setAttribute('aria-live', 'polite');
  const cta = el('button', 'cta');
  cta.type = 'button';
  const slots = positions.map(() => {
    const s = el('div', 'slot');
    s.append(el('span', 'slot-label'));
    return s;
  });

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
  const ask = el('textarea', 'ask');
  ask.maxLength = 500;
  ask.rows = 2;
  ask.placeholder = '마음속 질문을 적어 주세요 · 비워도 돼요';
  ask.setAttribute('aria-label', '질문(비워도 돼요)');
  ask.value = [...String(question)].slice(0, 500).join('');
  const panel = el('section', 'result');
  panel.setAttribute('aria-live', 'polite');
  root.append(...slots, ...cards, msg, ask, cta, panel);

  function setDeck(d) {
    deck = d;
    root.dataset.deck = d;
    // 절대 주소로 넣어야 CSS 파일 기준 상대 경로로 잘못 풀리지 않는다
    root.style.setProperty('--back-img', `url("${new URL(deckUrl(d, 'back'), document.baseURI).href}")`);
    for (const { slot, id } of pickedCards(state)) cards[state.picked[slot]].querySelector('img').src = deckUrl(d, id);
  }

  function reset() {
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
    root.className = `ritual ${state.phase}${still ? ' dragging' : ''}`;
    msg.innerHTML = MSG[state.phase](state);
    cta.hidden = !(state.phase === 'idle' || (state.phase === 'done' && panel.hidden));
    ask.hidden = state.phase !== 'idle';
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
      const cy = vh * 0.52;
      cards.forEach((c, i) => {
        c.classList.remove('off');
        place(c, vw / 2, cy - i * 0.25, ((i * 37) % 7) - 3, 1, w, h);
      });
      msg.style.top = `${cy - h / 2 - 96}px`;
      ask.style.top = `${cy + h / 2 + 22}px`;
      cta.style.top = `${cy + h / 2 + 96}px`;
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

    const top = BAR_H + 58;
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
      await openPayment(await api.order(btn.dataset.order), { api, genre: genre.id });
    } catch (err) {
      btn.disabled = false;
      btn.textContent = label;
      if (msg) msg.textContent = err?.message && !/^\/api\//.test(err.message) ? err.message : '결제를 열지 못했어요. 잠시 뒤 다시 눌러 주세요.';
    }
  }

  function startRitual() {
    if (!dispatch({ type: 'shuffle' })) return;
    const my = gen;
    // 서버가 정한 순서로 바꿔 끼운다. 실패하면 처음 만든 로컬 순서를 그대로 쓴다
    serverP = api.start(genre.id, ask.value.trim()).then(d => {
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
          panel.innerHTML = resultHtml({ reading, genre, plan, owner: typeof owner === 'function' ? owner() : owner, drawId });
          panel.hidden = false;
          render();
          panel.scrollTop = 0;
        }), T.flip + 200);
      }
      render();
    }
  }

  const onClick = e => {
    if (e.target.closest('.cta')) return state.phase === 'done' ? reset() : startRitual();
    if (e.target.closest('.again')) return reset();
    const pay = e.target.closest('.paid[data-order]');
    if (pay) return startPayment(pay);
    if (e.target.closest('.result, .ask')) return;
    const c = e.target.closest('.card');
    if (c) onCardClick(c);
  };
  const onResize = () => layout();

  root.addEventListener('click', onClick);
  root.addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onUp);
  root.addEventListener('wheel', onWheel, { passive: true });
  addEventListener('resize', onResize);

  // 첫 배치는 애니메이션 없이 제자리에 둔다
  root.classList.add('dragging');
  reset();
  setDeck(deck);
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('dragging')));

  return {
    setDeck,
    active: () => ['shuffling', 'picking', 'reveal'].includes(state.phase),
    destroy() {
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
