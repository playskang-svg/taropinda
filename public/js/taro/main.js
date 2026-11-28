// 진입점: 상단 조작(장르·소리)과 의식 화면을 연결한다.
import { mountRitual } from './ritual-view.js';
import { GENRES, genreById } from './genres.js';
import { httpApi } from './api.js';
import { createSound } from './sound.js';

const sound = createSound();
window.__taroSound = sound;
const root = document.getElementById('ritual');
const DECK = 'night-gold'; // 2026-11-26 사용자 선택(시안 1 밤하늘 금박), 78장 전부 그림 있음
const genreSel = document.getElementById('genreSel');
// 선생님 페이지에서 오면 ?genre= 로 장르를, ?q= 로 질문을 미리 채운다(질문은 첫 화면에만)
const qs = new URLSearchParams(location.search);
const startGenre = genreById(qs.get('genre')) ? qs.get('genre') : 'love';
let startQ = qs.get('q') || '';
genreSel.innerHTML = GENRES.map(g => `<option value="${g.id}"${g.id === startGenre ? ' selected' : ''}>${g.label}</option>`).join('');
const soundBtn = document.getElementById('soundBtn');

const paintSound = () => {
  soundBtn.textContent = sound.muted ? '🔇' : '🔊';
  soundBtn.setAttribute('aria-pressed', String(!sound.muted));
  soundBtn.setAttribute('aria-label', sound.muted ? '소리 켜기' : '소리 끄기');
};
soundBtn.addEventListener('click', () => {
  sound.setMuted(!sound.muted);
  paintSound();
  // 의식 도중에 소리를 켜면 그 자리에서 음악을 시작한다(이 클릭이 사용자 동작)
  if (!sound.muted && view?.active()) sound.start();
});
paintSound();

let view;
// 운영자면 결과 판에 상세 풀이 미리보기 링크가 붙는다
let isOwner = false;
httpApi.owner().then(v => { isOwner = v; });
const mount = () => {
  view?.destroy();
  sound.fadeOut(600);
  view = mountRitual(root, { genre: genreById(genreSel.value), deck: DECK, sound, owner: () => isOwner, question: startQ });
  startQ = '';
};
genreSel.addEventListener('change', mount);
mount();

// 반짝이는 빛 입자
const sky = document.querySelector('.sky');
for (let i = 0; i < 26; i++) {
  const s = document.createElement('i');
  s.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;--d:${8 + Math.random() * 10}s;--delay:${-Math.random() * 18}s;--sz:${1 + Math.random() * 2.2}px`;
  sky.appendChild(s);
}
