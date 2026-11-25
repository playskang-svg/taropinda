// 프로토타입 진입점: 상단 조작(덱·장 수·소리)과 의식 화면을 연결한다.
import { mountRitual, SPREADS } from './ritual-view.js';
import { createSound } from './sound.js';

const sound = createSound();
window.__taroSound = sound;
const root = document.getElementById('ritual');
const deckSel = document.getElementById('deckSel');
const needSel = document.getElementById('needSel');
const soundBtn = document.getElementById('soundBtn');

const paintSound = () => {
  soundBtn.textContent = sound.muted ? '🔇' : '🔊';
  soundBtn.setAttribute('aria-pressed', String(!sound.muted));
  soundBtn.setAttribute('aria-label', sound.muted ? '소리 켜기' : '소리 끄기');
};
soundBtn.addEventListener('click', () => { sound.setMuted(!sound.muted); paintSound(); });
paintSound();

let view;
const mount = () => {
  view?.destroy();
  const need = Number(needSel.value);
  view = mountRitual(root, { need, deck: deckSel.value, positions: SPREADS[need], sound });
};
needSel.addEventListener('change', mount);
deckSel.addEventListener('change', () => view.setDeck(deckSel.value));
mount();

// 반짝이는 빛 입자
const sky = document.querySelector('.sky');
for (let i = 0; i < 26; i++) {
  const s = document.createElement('i');
  s.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;--d:${8 + Math.random() * 10}s;--delay:${-Math.random() * 18}s;--sz:${1 + Math.random() * 2.2}px`;
  sky.appendChild(s);
}
